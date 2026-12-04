import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.hoisted(() => vi.fn());
const searchParams = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/",
  useSearchParams: () => searchParams.current,
}));

const { SearchField } = await import("./SearchField");

beforeEach(() => {
  vi.useFakeTimers();
  replace.mockReset();
  searchParams.current = new URLSearchParams("sort=visits-desc");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SearchField", () => {
  it("puts the query in the URL after a pause and keeps the sort", () => {
    render(<SearchField />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search links" }), { target: { value: " docs " } });
    expect(replace).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(300));
    expect(replace).toHaveBeenCalledWith("/?sort=visits-desc&q=docs", { scroll: false });
  });

  it("removes the query when the field is cleared", () => {
    searchParams.current = new URLSearchParams("q=docs");
    render(<SearchField />);

    const field = screen.getByRole("searchbox", { name: "Search links" });
    expect(field).toHaveValue("docs");

    fireEvent.change(field, { target: { value: "" } });
    act(() => vi.advanceTimersByTime(300));
    expect(replace).toHaveBeenCalledWith("/", { scroll: false });
  });
});
