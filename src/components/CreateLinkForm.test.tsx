import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createLinkAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions", () => ({ createLinkAction }));

const { CreateLinkForm } = await import("./CreateLinkForm");

beforeEach(() => {
  createLinkAction.mockReset();
});

describe("CreateLinkForm", () => {
  it("shows the host before the custom ending", () => {
    render(<CreateLinkForm baseUrl="https://s.example" />);
    expect(screen.getByText("s.example/")).toBeInTheDocument();
  });

  it("sends the form and shows the new link", async () => {
    const user = userEvent.setup();
    createLinkAction.mockResolvedValue({ status: "success", slug: "talk", message: "Short link is ready" });
    render(<CreateLinkForm baseUrl="https://s.example" />);

    await user.type(screen.getByLabelText("Long URL"), "example.com");
    await user.type(screen.getByLabelText(/Custom ending/), "talk");
    await user.click(screen.getByRole("button", { name: "Shorten" }));

    const formData: FormData = createLinkAction.mock.calls[0][1];
    expect(Object.fromEntries(formData)).toEqual({ url: "example.com", slug: "talk" });
    await screen.findByText(/Short link is ready/);
    expect(screen.getByRole("status")).toHaveTextContent("Short link is ready: s.example/talk");
    expect(screen.getByLabelText("Long URL")).toHaveValue("");
  });

  it("marks the invalid field and keeps what was typed", async () => {
    const user = userEvent.setup();
    createLinkAction.mockResolvedValue({
      status: "error",
      field: "slug",
      message: "“talk” is already taken.",
      values: { url: "example.com", slug: "talk" },
    });
    render(<CreateLinkForm baseUrl="https://s.example" />);

    await user.type(screen.getByLabelText("Long URL"), "example.com");
    await user.type(screen.getByLabelText(/Custom ending/), "talk");
    await user.click(screen.getByRole("button", { name: "Shorten" }));

    const slug = await screen.findByLabelText(/Custom ending/);
    expect(slug).toHaveAttribute("aria-invalid", "true");
    expect(slug).toHaveAccessibleDescription("“talk” is already taken.");
    expect(slug).toHaveValue("talk");
    expect(slug).toHaveFocus();
    expect(screen.getByLabelText("Long URL")).toHaveValue("example.com");
  });
});
