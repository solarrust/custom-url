// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getViewer: vi.fn(),
  resolveDeviceAuthorization: vi.fn(),
  // Like the real one, `redirect` stops the action by throwing.
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));

vi.mock("@/lib/auth", () => ({ getViewer: mocks.getViewer }));
vi.mock("@/lib/cli-auth", () => ({ resolveDeviceAuthorization: mocks.resolveDeviceAuthorization }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const { decideCliLogin } = await import("./actions");

function form(decision: "approve" | "deny", code = "BCDFGHJK") {
  const data = new FormData();
  data.set("code", code);
  data.set("decision", decision);
  return data;
}

const owner = { status: "owner", email: "owner@example.com", picture: null } as const;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("decideCliLogin", () => {
  it.each([
    ["a guest", { status: "guest" }],
    ["a verified stranger", { status: "forbidden", email: "stranger@example.com" }],
  ])("doesn’t let %s approve a login", async (_name, viewer) => {
    mocks.getViewer.mockResolvedValue(viewer);

    await expect(decideCliLogin(form("approve"))).rejects.toThrow("redirect:/cli?code=BCDFGHJK");
    expect(mocks.resolveDeviceAuthorization).not.toHaveBeenCalled();
  });

  it("lets the owner approve and records who did it", async () => {
    mocks.getViewer.mockResolvedValue(owner);
    mocks.resolveDeviceAuthorization.mockResolvedValue(true);

    await expect(decideCliLogin(form("approve"))).rejects.toThrow("redirect:/cli?result=approved");
    expect(mocks.resolveDeviceAuthorization).toHaveBeenCalledWith("BCDFGHJK", {
      approve: true,
      email: "owner@example.com",
    });
  });

  it("lets the owner deny", async () => {
    mocks.getViewer.mockResolvedValue(owner);
    mocks.resolveDeviceAuthorization.mockResolvedValue(true);

    await expect(decideCliLogin(form("deny"))).rejects.toThrow("redirect:/cli?result=denied");
    expect(mocks.resolveDeviceAuthorization).toHaveBeenCalledWith("BCDFGHJK", { approve: false });
  });

  it("reports an expired code", async () => {
    mocks.getViewer.mockResolvedValue(owner);
    mocks.resolveDeviceAuthorization.mockResolvedValue(false);

    await expect(decideCliLogin(form("approve"))).rejects.toThrow("redirect:/cli?result=expired");
  });
});
