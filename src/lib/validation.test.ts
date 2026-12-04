import { describe, expect, it } from "vitest";
import { parseSlug, parseSort, parseTargetUrl } from "./validation";

describe("parseTargetUrl", () => {
  it.each([
    ["https://example.com/a?b=1", "https://example.com/a?b=1"],
    ["  http://example.com  ", "http://example.com/"],
    ["example.com/path", "https://example.com/path"],
    ["sub.example.co.uk", "https://sub.example.co.uk/"],
    ["example.com:8080/a", "https://example.com:8080/a"],
  ])("accepts %s", (input, expected) => {
    expect(parseTargetUrl(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ["", "Enter a URL."],
    ["   ", "Enter a URL."],
    ["javascript:alert(1)", "Only http and https links are supported."],
    ["mailto:me@example.com", "Only http and https links are supported."],
    ["tel:+441234567890", "Only http and https links are supported."],
    ["ftp://example.com", "Only http and https links are supported."],
    ["https://localhost", "Add a domain, for example example.com."],
    ["not a url", "This doesn’t look like a URL."],
  ])("rejects %j", (input, error) => {
    expect(parseTargetUrl(input)).toEqual({ ok: false, error });
  });

  it.each(["https://s.example.com/talk", "S.EXAMPLE.COM/talk"])("rejects a link to the shortener itself: %j", (input) => {
    expect(parseTargetUrl(input, "s.example.com")).toEqual({ ok: false, error: "This is already a short link." });
  });

  it("accepts other hosts when the own host is set", () => {
    expect(parseTargetUrl("example.com", "s.example.com")).toEqual({ ok: true, value: "https://example.com/" });
  });
});

describe("parseSlug", () => {
  it("treats an empty value as “generate one”", () => {
    expect(parseSlug("  ")).toEqual({ ok: true, value: null });
  });

  it("drops a leading slash", () => {
    expect(parseSlug("/talk")).toEqual({ ok: true, value: "talk" });
  });

  it.each(["my talk", "a/b", "ünïcode", "x".repeat(65)])("rejects %j", (input) => {
    expect(parseSlug(input).ok).toBe(false);
  });

  it.each(["auth", "API", "cli"])("rejects the reserved %j", (input) => {
    expect(parseSlug(input)).toEqual({ ok: false, error: `“${input}” is reserved. Pick another one.` });
  });

  it.each(["_next", "_not-found", "_global-error"])("rejects %j: Next.js owns paths that start with “_”", (input) => {
    expect(parseSlug(input)).toEqual({ ok: false, error: "Endings can’t start with “_”." });
  });
});

describe("parseSort", () => {
  it("falls back to newest", () => {
    expect(parseSort(undefined)).toBe("newest");
    expect(parseSort("random")).toBe("newest");
    expect(parseSort(["visits-asc"])).toBe("newest");
  });

  it("keeps known values", () => {
    expect(parseSort("visits-desc")).toBe("visits-desc");
  });
});
