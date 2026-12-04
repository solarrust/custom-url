// @vitest-environment node
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const CLI = fileURLToPath(new URL("./surl.ts", import.meta.url));
const TOKEN = "surl_test";

type Link = { slug: string; shortUrl: string; originalUrl: string; visits: number; createdAt: string };

let server: Server;
let apiUrl: string;
let configDir: string;
let links: Link[];
let polls: number;
/** What the browser decided: the fake token endpoint answers with it after one pending poll. */
let decision: "approve" | "access_denied" | "expired_token";
/** Tokens that `DELETE /api/cli/session` revoked. */
let revoked: string[];

/** A tiny stand-in for the Short URL API. */
function fakeApi(request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse) {
  const send = (status: number, body?: unknown) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(body === undefined ? undefined : JSON.stringify(body));
  };
  const url = new URL(request.url ?? "/", apiUrl);
  const authorized = request.headers.authorization === `Bearer ${TOKEN}`;

  let raw = "";
  request.on("data", (chunk) => (raw += chunk));
  request.on("end", () => {
    const body = raw ? JSON.parse(raw) : {};

    if (url.pathname === "/api/cli/device") {
      return send(200, {
        device_code: "device",
        user_code: "BCDF-GHJK",
        verification_uri: `${apiUrl}/cli`,
        verification_uri_complete: `${apiUrl}/cli?code=BCDFGHJK`,
        expires_in: 600,
        interval: 0,
      });
    }
    if (url.pathname === "/api/cli/token") {
      if (body.device_code !== "device") return send(400, { error: "invalid_grant" });
      polls++;
      if (polls < 2) return send(400, { error: "authorization_pending" });
      return decision === "approve"
        ? send(200, { access_token: TOKEN, token_type: "Bearer", email: "owner@example.com" })
        : send(400, { error: decision });
    }
    if (!authorized) {
      return send(401, { error: { code: "unauthorized", message: "Log in first: run surl login." } });
    }
    if (url.pathname === "/api/cli/session") {
      revoked.push(TOKEN);
      return send(204);
    }
    if (url.pathname === "/api/me") return send(200, { email: "owner@example.com" });
    if (url.pathname === "/api/links" && request.method === "GET") return send(200, { links });
    if (url.pathname === "/api/links" && request.method === "POST") {
      if (links.some((link) => link.slug === body.slug)) {
        return send(409, { error: { code: "slug_taken", message: `“${body.slug}” is already taken.` } });
      }
      const link = { slug: body.slug ?? "k7m2qd", shortUrl: `${apiUrl}/${body.slug ?? "k7m2qd"}`, originalUrl: body.url, visits: 0, createdAt: "2026-12-04T10:00:00.000Z" };
      links.push(link);
      return send(201, { created: true, link });
    }
    const slug = decodeURIComponent(url.pathname.replace("/api/links/", ""));
    const link = links.find((item) => item.slug === slug);
    if (!link) return send(404, { error: { code: "not_found", message: `No link “${slug}”.` } });
    if (request.method === "DELETE") {
      links = links.filter((item) => item !== link);
      return send(204);
    }
    return send(200, { link });
  });
}

// A token from the developer’s own shell must not leak into the tests.
const baseEnv = { ...process.env };
delete baseEnv.SURL_TOKEN;

function surl(args: string[], env: Record<string, string> = {}) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    execFile(
      process.execPath,
      [CLI, ...args],
      { env: { ...baseEnv, NO_COLOR: "1", SURL_CONFIG: join(configDir, "config.json"), SURL_API_URL: apiUrl, ...env } },
      (error, stdout, stderr) => resolve({ code: error ? Number(error.code) : 0, stdout, stderr }),
    );
  });
}

beforeAll(async () => {
  server = createServer(fakeApi);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  apiUrl = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});

afterAll(() => {
  server.close();
});

beforeEach(async () => {
  configDir = await mkdtemp(join(tmpdir(), "surl-"));
  links = [{ slug: "talk", shortUrl: `${apiUrl}/talk`, originalUrl: "https://example.com/slides", visits: 3, createdAt: "2026-11-02T10:00:00.000Z" }];
  polls = 0;
  decision = "approve";
  revoked = [];
  return () => rm(configDir, { recursive: true, force: true });
});

describe("surl", () => {
  it("logs in with the device flow and keeps the token private", async () => {
    const result = await surl(["login", "--json"]);

    expect(result.code).toBe(0);
    expect(result.stderr).toContain(`Open ${apiUrl}/cli?code=BCDFGHJK and confirm the code BCDF-GHJK.`);
    expect(JSON.parse(result.stdout)).toEqual({ email: "owner@example.com", apiUrl });

    const configPath = join(configDir, "config.json");
    expect(JSON.parse(await readFile(configPath, "utf8"))).toMatchObject({ token: TOKEN });
    expect((await stat(configPath)).mode & 0o777).toBe(0o600);

    const whoami = await surl(["whoami", "--json"]);
    expect(JSON.parse(whoami.stdout)).toEqual({ email: "owner@example.com", apiUrl });
  });

  it.each([
    ["access_denied", "Access was denied in the browser.", 1],
    ["expired_token", "The code expired. Run surl login again.", 3],
  ] as const)("stops on %s without saving a token", async (answer, message, code) => {
    decision = answer;

    const result = await surl(["login", "--json"]);

    expect(result.code).toBe(code);
    expect(JSON.parse(result.stdout)).toEqual({ error: { code: answer, message } });
    await expect(stat(join(configDir, "config.json"))).rejects.toThrow();
  });

  it("sends the saved token only to the site that issued it", async () => {
    const other = createServer((request, response) => {
      seen.push(request.headers.authorization);
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { code: "unauthorized", message: "Log in first: run surl login." } }));
    });
    const seen: (string | undefined)[] = [];
    await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
    const address = other.address();
    const otherUrl = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;

    await surl(["login", "--json"]);
    const result = await surl(["whoami", "--json"], { SURL_API_URL: otherUrl });
    other.close();

    expect(result.code).toBe(3);
    expect(seen.every((header) => header === undefined)).toBe(true);
  });

  it("explains how to log in and exits with 3", async () => {
    const result = await surl(["ls", "--json"]);

    expect(result.code).toBe(3);
    expect(JSON.parse(result.stdout)).toEqual({
      error: { code: "unauthorized", message: "You are not logged in. Run surl login." },
    });
  });

  it("takes the token from SURL_TOKEN", async () => {
    const result = await surl(["ls", "--json"], { SURL_TOKEN: TOKEN });
    expect(JSON.parse(result.stdout).links).toHaveLength(1);
  });

  it("prints a table for people", async () => {
    const result = await surl(["ls"], { SURL_TOKEN: TOKEN });

    expect(result.stdout).toMatch(/SLUG\s+VISITS\s+CREATED\s+DESTINATION/);
    expect(result.stdout).toMatch(/talk\s+3\s+2 Nov 2026\s+example\.com\/slides/);
  });

  it("keeps long destinations whole when piped", async () => {
    const long = `https://example.com/${"a".repeat(300)}`;
    links.push({ slug: "long", shortUrl: `${apiUrl}/long`, originalUrl: long, visits: 0, createdAt: "2026-11-03T10:00:00.000Z" });

    const result = await surl(["ls"], { SURL_TOKEN: TOKEN });

    expect(result.stdout).toContain(long.replace("https://", ""));
  });

  it("creates a link", async () => {
    const result = await surl(["add", "example.org", "cv", "--json"], { SURL_TOKEN: TOKEN });

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ created: true, link: { slug: "cv", shortUrl: `${apiUrl}/cv` } });
  });

  it("exits with 5 for a taken slug", async () => {
    const result = await surl(["add", "example.org", "talk"], { SURL_TOKEN: TOKEN });

    expect(result.code).toBe(5);
    expect(result.stderr).toContain("✖ “talk” is already taken.");
  });

  it("deletes only with --yes when nobody can answer", async () => {
    const refused = await surl(["rm", "talk"], { SURL_TOKEN: TOKEN });
    expect(refused.code).toBe(2);
    expect(refused.stderr).toContain("Add --yes to delete without a question.");

    const deleted = await surl(["rm", "talk", "--yes", "--json"], { SURL_TOKEN: TOKEN });
    expect(JSON.parse(deleted.stdout)).toEqual({ deleted: "talk" });

    const missing = await surl(["show", "talk"], { SURL_TOKEN: TOKEN });
    expect(missing.code).toBe(4);
  });

  it("exits with 2 on wrong usage", async () => {
    expect((await surl(["add"])).code).toBe(2);
    expect((await surl(["ls", "--sort", "random"], { SURL_TOKEN: TOKEN })).code).toBe(2);
  });

  it("takes a full short link, but not a destination URL or an empty slug", async () => {
    const shown = await surl(["show", `${apiUrl}/talk`, "--json"], { SURL_TOKEN: TOKEN });
    expect(JSON.parse(shown.stdout)).toMatchObject({ link: { slug: "talk" } });

    const foreign = await surl(["rm", "https://example.com/talk", "--yes", "--json"], { SURL_TOKEN: TOKEN });
    expect(foreign.code).toBe(2);
    expect(JSON.parse(foreign.stdout)).toMatchObject({ error: { code: "invalid_slug" } });
    expect(links.map((link) => link.slug)).toEqual(["talk"]);

    const empty = await surl(["show", "", "--json"], { SURL_TOKEN: TOKEN });
    expect(empty.code).toBe(2);
    expect(JSON.parse(empty.stdout)).toEqual({ error: { code: "invalid_slug", message: "The slug is empty." } });
  });

  it("logs out, revokes the token on the server and forgets it", async () => {
    await surl(["login", "--json"]);
    const result = await surl(["logout"]);

    expect(result.stdout).toContain("✔ Logged out");
    expect(revoked).toEqual([TOKEN]);
    expect((await surl(["whoami"])).code).toBe(3);
  });

  it("revokes the old token on a new login", async () => {
    await surl(["login", "--json"]);
    polls = 0;
    await surl(["login", "--json"]);

    expect(revoked).toEqual([TOKEN]);
  });
});
