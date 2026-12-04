// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  trackVisit: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
}));

vi.mock("@/lib/links", () => ({ trackVisit: mocks.trackVisit }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect, notFound: mocks.notFound }));

const { default: ShortLinkRedirect } = await import("./page");

const open = (slug: string) =>
  ShortLinkRedirect({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("short link page", () => {
  it("redirects to the target", async () => {
    mocks.trackVisit.mockResolvedValue("https://example.com/");

    await expect(open("talk")).rejects.toThrow("redirect:https://example.com/");
    expect(mocks.trackVisit).toHaveBeenCalledWith("talk");
  });

  it("decodes older non-ASCII endings", async () => {
    mocks.trackVisit.mockResolvedValue("https://example.com/");

    await expect(open("%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82")).rejects.toThrow("redirect:");
    expect(mocks.trackVisit).toHaveBeenCalledWith("привет");
  });

  it("looks up a malformed escape as is and answers 404", async () => {
    mocks.trackVisit.mockResolvedValue(null);

    await expect(open("%E0%A4%A")).rejects.toThrow("not-found");
    expect(mocks.trackVisit).toHaveBeenCalledWith("%E0%A4%A");
  });
});
