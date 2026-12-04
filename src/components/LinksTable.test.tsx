import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LinkView } from "@/lib/links";

vi.mock("@/app/actions", () => ({ deleteLinkAction: vi.fn() }));

const { LinksTable } = await import("./LinksTable");

const links: LinkView[] = [
  { id: "1", slug: "talk", originalUrl: "https://example.com/slides", visits: 3, createdAt: "2026-11-02T10:00:00.000Z" },
  { id: "2", slug: "cv", originalUrl: "https://example.org/", visits: 1, createdAt: "2026-10-01T10:00:00.000Z" },
];

describe("LinksTable", () => {
  it("shows one row per link", () => {
    render(<LinksTable links={links} baseUrl="https://s.example" query="" sort="newest" />);

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);

    const first = within(rows[0]);
    expect(first.getByRole("link", { name: "s.example/talk" })).toHaveAttribute("href", "/talk");
    expect(first.getByRole("link", { name: "example.com/slides" })).toHaveAttribute("href", "https://example.com/slides");
    expect(first.getByRole("button", { name: "Copy https://s.example/talk" })).toBeInTheDocument();
    expect(first.getByText("2 Nov 2026")).toBeInTheDocument();
  });

  it.each([
    ["newest", "/?q=doc&sort=visits-desc", undefined],
    ["visits-desc", "/?q=doc&sort=visits-asc", "descending"],
    ["visits-asc", "/?q=doc", "ascending"],
  ] as const)("cycles the sort from %s", (sort, href, ariaSort) => {
    render(<LinksTable links={links} baseUrl="https://s.example" query="doc" sort={sort} />);

    const header = screen.getByRole("columnheader", { name: "Visits" });
    expect(within(header).getByRole("link")).toHaveAttribute("href", href);
    if (ariaSort) {
      expect(header).toHaveAttribute("aria-sort", ariaSort);
    } else {
      expect(header).not.toHaveAttribute("aria-sort");
    }
  });

  it("explains an empty search", () => {
    render(<LinksTable links={[]} baseUrl="https://s.example" query="zzz" sort="newest" />);
    expect(screen.getByText(/Nothing matches/)).toHaveTextContent("Nothing matches zzz.");
  });

  it("invites to create the first link", () => {
    render(<LinksTable links={[]} baseUrl="https://s.example" query="" sort="newest" />);
    expect(screen.getByText("No links yet. Shorten your first one above.")).toBeInTheDocument();
  });
});
