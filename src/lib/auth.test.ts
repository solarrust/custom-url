import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./auth0", () => ({ auth0: { getSession: vi.fn() } }));

const { isOwner } = await import("./auth");

describe("isOwner", () => {
  beforeEach(() => {
    vi.stubEnv("ALLOWED_EMAIL", "Owner@Example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts the allowed verified email in any case", () => {
    expect(isOwner({ email: "owner@example.com", email_verified: true })).toBe(true);
  });

  it("rejects an unverified email", () => {
    expect(isOwner({ email: "owner@example.com", email_verified: false })).toBe(false);
    expect(isOwner({ email: "owner@example.com" })).toBe(false);
  });

  it("rejects other users and guests", () => {
    expect(isOwner({ email: "someone@example.com", email_verified: true })).toBe(false);
    expect(isOwner(null)).toBe(false);
  });

  it("rejects everyone when ALLOWED_EMAIL is not set", () => {
    vi.stubEnv("ALLOWED_EMAIL", "");
    expect(isOwner({ email: "", email_verified: true })).toBe(false);
  });
});
