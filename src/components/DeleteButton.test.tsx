import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const deleteLinkAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions", () => ({ deleteLinkAction }));

const { DeleteButton } = await import("./DeleteButton");

beforeEach(() => {
  deleteLinkAction.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DeleteButton", () => {
  it("asks for confirmation before deleting", async () => {
    const user = userEvent.setup();
    deleteLinkAction.mockResolvedValue({ ok: true });
    render(<DeleteButton id="42" label="talk" />);

    await user.click(screen.getByRole("button", { name: "Delete talk" }));
    expect(deleteLinkAction).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete? Confirm deleting talk" }));
    expect(deleteLinkAction).toHaveBeenCalledWith("42");
  });

  it("cancels the confirmation when focus leaves", async () => {
    const user = userEvent.setup();
    render(<DeleteButton id="42" label="talk" />);

    await user.click(screen.getByRole("button", { name: "Delete talk" }));
    await user.tab();

    expect(screen.getByRole("button", { name: "Delete talk" })).toBeInTheDocument();
  });

  it("shows the error from the server", async () => {
    const user = userEvent.setup();
    deleteLinkAction.mockResolvedValue({ ok: false, message: "Your session has expired. Log in again." });
    render(<DeleteButton id="42" label="talk" />);

    await user.click(screen.getByRole("button", { name: "Delete talk" }));
    await user.click(screen.getByRole("button", { name: "Delete? Confirm deleting talk" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has expired. Log in again.");
    expect(screen.getByRole("button", { name: "Delete talk" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Delete talk" })).toHaveFocus();
  });

  it("stays armed while it has focus", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<DeleteButton id="42" label="talk" />);

    await user.click(screen.getByRole("button", { name: "Delete talk" }));
    act(() => vi.advanceTimersByTime(5000));

    expect(screen.getByRole("button", { name: "Delete? Confirm deleting talk" })).toHaveFocus();
  });
});
