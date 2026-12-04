// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  pollDeviceAuthorization,
  resolveDeviceAuthorization,
  startDeviceAuthorization,
} from "@/lib/cli-auth";
import { setupMemoryDatabase } from "@/test/memory-db";

// The Auth0 client reads its settings on import: the API never uses it.
vi.mock("@/lib/auth0", () => ({ auth0: { getSession: vi.fn() } }));

const { GET: listLinks, POST: createLink } = await import("./links/route");
const { GET: getLink, DELETE: deleteLink } = await import("./links/[slug]/route");
const { GET: me } = await import("./me/route");
const { POST: startDevice } = await import("./cli/device/route");
const { POST: pollToken } = await import("./cli/token/route");
const { DELETE: revokeSession } = await import("./cli/session/route");

setupMemoryDatabase();

beforeAll(() => {
  vi.stubEnv("ALLOWED_EMAIL", "owner@example.com");
  vi.stubEnv("APP_BASE_URL", "https://s.example");
});

afterAll(() => {
  vi.unstubAllEnvs();
});

async function issueToken(email = "owner@example.com") {
  const { deviceCode, userCode } = (await startDeviceAuthorization("test"))!;
  await resolveDeviceAuthorization(userCode, { approve: true, email });
  const result = await pollDeviceAuthorization(deviceCode);
  if (result.status !== "approved") throw new Error("no token");
  return result.token;
}

function request(path: string, init: { method?: string; token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`https://s.example${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

describe("authentication", () => {
  it("refuses requests without a valid token", async () => {
    for (const response of [
      await listLinks(request("/api/links")),
      await listLinks(request("/api/links", { token: "surl_fake" })),
      await me(request("/api/me")),
    ]) {
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toEqual({
        error: { code: "unauthorized", message: "Log in first: run surl login." },
      });
    }
  });

  it("refuses a token of an email that is no longer allowed", async () => {
    const token = await issueToken("former@example.com");
    expect((await me(request("/api/me", { token }))).status).toBe(401);
  });

  describe.each([
    ["without a token", async () => undefined],
    ["with a token of a former owner", () => issueToken("former@example.com")],
  ])("every protected handler, %s", (_name, getToken) => {
    it.each([
      ["GET /api/links", (token?: string) => listLinks(request("/api/links", { token }))],
      ["POST /api/links", (token?: string) =>
        createLink(request("/api/links", { method: "POST", token, body: { url: "example.org", slug: "new" } }))],
      ["GET /api/links/[slug]", (token?: string) => getLink(request("/api/links/talk", { token }), params("talk"))],
      ["DELETE /api/links/[slug]", (token?: string) =>
        deleteLink(request("/api/links/talk", { method: "DELETE", token }), params("talk"))],
      ["GET /api/me", (token?: string) => me(request("/api/me", { token }))],
    ])("%s answers 401 and changes nothing", async (_route, call) => {
      const owner = await issueToken();
      await createLink(request("/api/links", { method: "POST", token: owner, body: { url: "example.com", slug: "talk" } }));

      const response = await call(await getToken());

      expect(response.status).toBe(401);
      const links = await (await listLinks(request("/api/links", { token: owner }))).json();
      expect(links.links.map((link: { slug: string }) => link.slug)).toEqual(["talk"]);
    });
  });

  it("tells who is logged in", async () => {
    const token = await issueToken();
    await expect((await me(request("/api/me", { token }))).json()).resolves.toEqual({ email: "owner@example.com" });
  });
});

describe("device login over HTTP", () => {
  it("goes from a code to a token", async () => {
    const started = await startDevice(request("/api/cli/device", { method: "POST", body: { client_name: "mika@laptop" } }));
    const device = await started.json();

    expect(device).toMatchObject({
      user_code: expect.stringMatching(/^[A-Z]{4}-[A-Z]{4}$/),
      verification_uri: "https://s.example/cli",
      expires_in: 600,
      interval: 5,
    });
    expect(device.verification_uri_complete).toBe(`https://s.example/cli?code=${device.user_code.replace("-", "")}`);

    const pending = await pollToken(request("/api/cli/token", { method: "POST", body: { device_code: device.device_code } }));
    expect(pending.status).toBe(400);
    await expect(pending.json()).resolves.toEqual({ error: "authorization_pending" });

    await resolveDeviceAuthorization(device.user_code, { approve: true, email: "owner@example.com" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 5000);
    const granted = await pollToken(request("/api/cli/token", { method: "POST", body: { device_code: device.device_code } }));
    vi.useRealTimers();

    const body = await granted.json();
    expect(body).toMatchObject({ token_type: "Bearer", email: "owner@example.com" });

    expect((await revokeSession(request("/api/cli/session", { method: "DELETE", token: body.access_token }))).status).toBe(204);
    expect((await me(request("/api/me", { token: body.access_token }))).status).toBe(401);
  });

  it("rejects a malformed poll", async () => {
    const response = await pollToken(request("/api/cli/token", { method: "POST", body: {} }));
    await expect(response.json()).resolves.toEqual({ error: "invalid_request" });
  });
});

describe("links API", () => {
  it("creates, lists, reads and deletes a link", async () => {
    const token = await issueToken();

    const created = await createLink(request("/api/links", { method: "POST", token, body: { url: "example.com/a", slug: "/talk" } }));
    expect(created.status).toBe(201);
    await expect(created.json()).resolves.toMatchObject({
      created: true,
      link: { slug: "talk", shortUrl: "https://s.example/talk", originalUrl: "https://example.com/a", visits: 0 },
    });

    const again = await createLink(request("/api/links", { method: "POST", token, body: { url: "https://example.com/a" } }));
    expect(again.status).toBe(200);
    await expect(again.json()).resolves.toMatchObject({ created: false, link: { slug: "talk" } });

    const listed = await (await listLinks(request("/api/links?q=EXAMPLE", { token }))).json();
    expect(listed.links.map((link: { slug: string }) => link.slug)).toEqual(["talk"]);

    expect((await getLink(request("/api/links/talk", { token }), params("talk"))).status).toBe(200);
    expect((await deleteLink(request("/api/links/talk", { method: "DELETE", token }), params("talk"))).status).toBe(204);

    const missing = await getLink(request("/api/links/talk", { token }), params("talk"));
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: { code: "not_found", message: "No link “talk”." } });
  });

  it.each([
    [{ url: "nope" }, 400, "invalid_url"],
    [{ url: "example.com", slug: "a b" }, 400, "invalid_slug"],
    [{ slug: "x" }, 400, "invalid_request"],
  ])("rejects %j", async (body, status, code) => {
    const token = await issueToken();
    const response = await createLink(request("/api/links", { method: "POST", token, body }));

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });

  it("answers 409 for a taken slug", async () => {
    const token = await issueToken();
    await createLink(request("/api/links", { method: "POST", token, body: { url: "example.com", slug: "talk" } }));

    const response = await createLink(request("/api/links", { method: "POST", token, body: { url: "example.org", slug: "talk" } }));
    expect(response.status).toBe(409);
  });

  it("answers 409 when the URL already has another slug", async () => {
    const token = await issueToken();
    await createLink(request("/api/links", { method: "POST", token, body: { url: "example.com", slug: "talk" } }));

    const response = await createLink(request("/api/links", { method: "POST", token, body: { url: "example.com", slug: "demo" } }));
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "url_exists", message: "This URL already has the short link /talk." },
    });
  });

  it("refuses a link to the shortener itself", async () => {
    const token = await issueToken();
    const response = await createLink(
      request("/api/links", { method: "POST", token, body: { url: "https://s.example/talk", slug: "talk" } }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: { code: "invalid_url", message: "This is already a short link." },
    });
  });

  it.each(["0", "-5", "abc"])("rejects limit=%s", async (limit) => {
    const token = await issueToken();
    const response = await listLinks(request(`/api/links?limit=${limit}`, { token }));
    expect(response.status).toBe(400);
  });
});
