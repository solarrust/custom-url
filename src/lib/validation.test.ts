import { describe, expect, it } from "vitest";
import { parseSlug, parseSort, parseTargetUrl } from "./validation";

describe("parseTargetUrl", () => {
  it.each([
    ["https://example.com/a?b=1", "https://example.com/a?b=1"],
    ["  http://example.com  ", "http://example.com/"],
    ["example.com/path", "https://example.com/path"],
    ["sub.example.co.uk", "https://sub.example.co.uk/"],
  ])("accepts %s", (input, expected) => {
    expect(parseTargetUrl(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ["", "Enter a URL."],
    ["   ", "Enter a URL."],
    ["javascript:alert(1)", "This doesn’t look like a URL."],
    ["ftp://example.com", "Only http and https links are supported."],
    ["https://localhost", "Add a domain, for example example.com."],
    ["not a url", "This doesn’t look like a URL."],
  ])("rejects %j", (input, error) => {
    expect(parseTargetUrl(input)).toEqual({ ok: false, error });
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

  it.each(["auth", "API", "_next"])("rejects the reserved %j", (input) => {
    expect(parseSlug(input)).toEqual({ ok: false, error: `“${input}” is reserved. Pick another one.` });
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
