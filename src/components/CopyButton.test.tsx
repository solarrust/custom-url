import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CopyButton } from "./CopyButton";

describe("CopyButton", () => {
  it("copies the value and confirms", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    render(<CopyButton value="https://s.example/talk" />);
    await user.click(screen.getByRole("button", { name: "Copy https://s.example/talk" }));

    expect(writeText).toHaveBeenCalledWith("https://s.example/talk");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("says so when the clipboard is unavailable", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));

    render(<CopyButton value="x" />);
    await user.click(screen.getByRole("button", { name: "Copy x" }));

    expect(
      screen.getByRole("button", { name: "Couldn’t copy. Select the link and copy it by hand." }),
    ).toBeInTheDocument();
  });

  it("announces the result in the shared live region", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    render(
      <>
        <p id="announcer" role="status" />
        <CopyButton value="x" />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Copy x" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Copied"));
  });
});
