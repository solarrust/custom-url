// @vitest-environment node
import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupMemoryDatabase } from "@/test/memory-db";
import {
  findPendingAuthorization,
  formatUserCode,
  normalizeUserCode,
  pollDeviceAuthorization,
  resolveDeviceAuthorization,
  revokeToken,
  startDeviceAuthorization,
  verifyToken,
} from "./cli-auth";

setupMemoryDatabase();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

describe("user codes", () => {
  it("accepts any case and separators", () => {
    expect(normalizeUserCode("bcdf-ghjk")).toBe("BCDFGHJK");
    expect(normalizeUserCode(" BCDF GHJK ")).toBe("BCDFGHJK");
    expect(formatUserCode("BCDFGHJK")).toBe("BCDF-GHJK");
  });
});

describe("device authorization", () => {
  it("issues a token once after approval", async () => {
    const { deviceCode, userCode } = (await startDeviceAuthorization("mika@laptop"))!;
    expect(userCode).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{8}$/);

    await expect(pollDeviceAuthorization(deviceCode)).resolves.toEqual({ status: "authorization_pending" });
    await expect(findPendingAuthorization(formatUserCode(userCode).toLowerCase())).resolves.toMatchObject({
      userCode,
      clientName: "mika@laptop",
    });

    await expect(resolveDeviceAuthorization(userCode, { approve: true, email: "owner@example.com" })).resolves.toBe(true);

    const result = await pollDeviceAuthorization(deviceCode);
    expect(result).toMatchObject({ status: "approved", email: "owner@example.com" });
    const token = result.status === "approved" ? result.token : "";
    expect(token).toMatch(/^surl_/);

    // The same device code can’t get a second token.
    await expect(pollDeviceAuthorization(deviceCode)).resolves.toEqual({ status: "expired_token" });
    await expect(verifyToken(token)).resolves.toEqual({ email: "owner@example.com" });
  });

  it("asks to slow down when polled too often", async () => {
    const { deviceCode } = (await startDeviceAuthorization("laptop"))!;

    await pollDeviceAuthorization(deviceCode);
    await expect(pollDeviceAuthorization(deviceCode)).resolves.toEqual({ status: "slow_down" });

    later(5);
    await expect(pollDeviceAuthorization(deviceCode)).resolves.toEqual({ status: "authorization_pending" });
  });

  it("reports a denied request", async () => {
    const { deviceCode, userCode } = (await startDeviceAuthorization("laptop"))!;

    await resolveDeviceAuthorization(userCode, { approve: false });

    await expect(pollDeviceAuthorization(deviceCode)).resolves.toEqual({ status: "access_denied" });
    await expect(findPendingAuthorization(userCode)).resolves.toBeNull();
  });

  it("expires after ten minutes", async () => {
    const { deviceCode, userCode } = (await startDeviceAuthorization("laptop"))!;

    later(601);

    await expect(findPendingAuthorization(userCode)).resolves.toBeNull();
    await expect(resolveDeviceAuthorization(userCode, { approve: true, email: "owner@example.com" })).resolves.toBe(false);
    await expect(pollDeviceAuthorization(deviceCode)).resolves.toEqual({ status: "expired_token" });
  });

  it("rejects an unknown device code", async () => {
    await expect(pollDeviceAuthorization("nope")).resolves.toEqual({ status: "expired_token" });
  });
});

describe("tokens", () => {
  it("stop working after revocation", async () => {
    const { deviceCode, userCode } = (await startDeviceAuthorization("laptop"))!;
    await resolveDeviceAuthorization(userCode, { approve: true, email: "owner@example.com" });
    const result = await pollDeviceAuthorization(deviceCode);
    const token = result.status === "approved" ? result.token : "";

    await expect(revokeToken(token)).resolves.toBe(true);
    await expect(verifyToken(token)).resolves.toBeNull();
  });

  it("ignores strings that are not tokens", async () => {
    await expect(verifyToken("random")).resolves.toBeNull();
  });
});

describe("storage", () => {
  it("keeps only hashes of device codes and tokens", async () => {
    const { deviceCode, userCode } = (await startDeviceAuthorization("laptop"))!;
    await resolveDeviceAuthorization(userCode, { approve: true, email: "owner@example.com" });
    const result = await pollDeviceAuthorization(deviceCode);
    if (result.status !== "approved") throw new Error("no token");

    const stored = JSON.stringify([
      await mongoose.connection.collection("cli_device_authorizations").find().toArray(),
      await mongoose.connection.collection("cli_tokens").find().toArray(),
    ]);
    expect(stored).not.toContain(deviceCode);
    expect(stored).not.toContain(result.token);
    expect(stored).not.toContain(result.token.replace(/^surl_/, ""));
  });
});

describe("device endpoint limits", () => {
  it("stops opening requests from one address when three are waiting", async () => {
    for (let i = 0; i < 3; i++) await startDeviceAuthorization("laptop", "203.0.113.7");
    await expect(startDeviceAuthorization("laptop", "203.0.113.7")).resolves.toBeNull();
    // Another address still gets a code: one client can’t lock the owner out.
    await expect(startDeviceAuthorization("laptop", "198.51.100.1")).resolves.not.toBeNull();

    later(11 * 60);
    await expect(startDeviceAuthorization("laptop", "203.0.113.7")).resolves.not.toBeNull();
  });

  it("stops opening requests when too many are waiting overall", async () => {
    for (let i = 0; i < 200; i++) await startDeviceAuthorization("laptop", `10.0.${i >> 8}.${i & 255}`);
    await expect(startDeviceAuthorization("laptop", "198.51.100.1")).resolves.toBeNull();
  });

  it("keeps who asked and when", async () => {
    const { userCode } = (await startDeviceAuthorization("laptop", "203.0.113.7"))!;
    await expect(findPendingAuthorization(userCode)).resolves.toMatchObject({
      clientName: "laptop",
      requestedFrom: "203.0.113.7",
      createdAt: expect.any(Date),
    });
  });
});
