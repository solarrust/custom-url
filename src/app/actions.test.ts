// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hasOwnerSession: vi.fn(),
  createLink: vi.fn(),
  deleteLink: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ hasOwnerSession: mocks.hasOwnerSession }));
vi.mock("@/lib/links", () => ({ createLink: mocks.createLink, deleteLink: mocks.deleteLink }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/lib/base-url", () => ({ getBaseUrl: async () => "https://s.example.com" }));

const { createLinkAction, deleteLinkAction } = await import("./actions");

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const idle = { status: "idle" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasOwnerSession.mockResolvedValue(true);
});

describe("createLinkAction", () => {
  it("refuses guests before touching the database", async () => {
    mocks.hasOwnerSession.mockResolvedValue(false);

    const state = await createLinkAction(idle, form({ url: "example.com", slug: "" }));

    expect(state).toMatchObject({ status: "error", message: "Your session has expired. Log in again." });
    expect(mocks.createLink).not.toHaveBeenCalled();
  });

  it("returns field errors and keeps the typed values", async () => {
    const state = await createLinkAction(idle, form({ url: "nope", slug: "x" }));

    expect(state).toEqual({
      status: "error",
      field: "url",
      message: "Add a domain, for example example.com.",
      values: { url: "nope", slug: "x" },
    });
  });

  it("creates a link from normalised input", async () => {
    mocks.createLink.mockResolvedValue({ status: "created", slug: "talk" });

    const state = await createLinkAction(idle, form({ url: "example.com", slug: "/talk" }));

    expect(mocks.createLink).toHaveBeenCalledWith("https://example.com/", "talk");
    expect(mocks.refresh).toHaveBeenCalled();
    expect(state).toEqual({ status: "success", slug: "talk", message: "Short link is ready" });
  });

  it("reports a taken slug on the slug field", async () => {
    mocks.createLink.mockResolvedValue({ status: "slug-taken", slug: "talk" });

    const state = await createLinkAction(idle, form({ url: "example.com", slug: "talk" }));

    expect(state).toMatchObject({ status: "error", field: "slug", message: "“talk” is already taken." });
  });

  it("keeps the typed ending when the URL already has another one", async () => {
    mocks.createLink.mockResolvedValue({ status: "exists", slug: "cq" });

    const state = await createLinkAction(idle, form({ url: "example.com", slug: "talk" }));

    expect(state).toEqual({
      status: "error",
      field: "slug",
      message: "This URL already has the short link /cq.",
      values: { url: "example.com", slug: "talk" },
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("shows the existing link when no ending was typed", async () => {
    mocks.createLink.mockResolvedValue({ status: "exists", slug: "cq" });

    const state = await createLinkAction(idle, form({ url: "example.com", slug: "" }));

    expect(state).toEqual({ status: "success", slug: "cq", message: "This URL already has a short link" });
  });

  it("refuses a link to the shortener itself", async () => {
    const state = await createLinkAction(idle, form({ url: "s.example.com/talk", slug: "" }));

    expect(state).toMatchObject({ status: "error", field: "url", message: "This is already a short link." });
    expect(mocks.createLink).not.toHaveBeenCalled();
  });

  it("hides unexpected errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.createLink.mockRejectedValue(new Error("connection refused"));

    const state = await createLinkAction(idle, form({ url: "example.com", slug: "" }));

    expect(state).toMatchObject({ status: "error", message: "Something went wrong. Try again." });
  });
});

describe("deleteLinkAction", () => {
  it("refuses guests", async () => {
    mocks.hasOwnerSession.mockResolvedValue(false);

    await expect(deleteLinkAction("id")).resolves.toEqual({ ok: false, message: "Your session has expired. Log in again." });
    expect(mocks.deleteLink).not.toHaveBeenCalled();
  });

  it("deletes for the owner", async () => {
    mocks.deleteLink.mockResolvedValue(true);

    await expect(deleteLinkAction("id")).resolves.toEqual({ ok: true });
    expect(mocks.deleteLink).toHaveBeenCalledWith("id");
  });

  it("reports a link that is already gone", async () => {
    mocks.deleteLink.mockResolvedValue(false);

    await expect(deleteLinkAction("id")).resolves.toEqual({ ok: false, message: "This link is already gone." });
  });
});
