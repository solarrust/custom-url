import { hostname, userInfo } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import * as prompts from "@clack/prompts";
import open from "open";
import { ApiClient } from "../api.ts";
import { clearConfig, normalizeApiUrl, readConfig, resolveSettings, writeConfig } from "../config.ts";
import { CliError, ExitCode } from "../errors.ts";
import { c, info, isInteractive, output, printJson, success } from "../ui.ts";

type DeviceResponse = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete: string;
  expires_in: number;
  interval: number;
};

type TokenResponse = { access_token: string; email: string } | { error: string };

function deviceName(): string {
  try {
    return `${userInfo().username}@${hostname()}`;
  } catch {
    return hostname();
  }
}

const LOGIN_AGAIN = "The code expired. Run surl login again.";

/** Polls the token endpoint until the owner approves or denies the request (RFC 8628). */
async function waitForApproval(client: ApiClient, device: DeviceResponse) {
  let interval = device.interval;
  const deadline = Date.now() + device.expires_in * 1000;

  while (Date.now() < deadline) {
    await sleep(interval * 1000);

    // A network hiccup or a 5xx during a 10-minute wait is not a reason to give up.
    const response = await client.send("POST", "/api/cli/token", { device_code: device.device_code }).catch(() => null);
    if (!response || response.status >= 500) continue;
    const body = (await response.json().catch(() => null)) as TokenResponse | null;
    if (!body) continue;

    if ("access_token" in body) return body;

    switch (body.error) {
      case "authorization_pending":
        continue;
      case "slow_down":
        interval += 5;
        continue;
      case "access_denied":
        // Not `unauthorized`: logging in again would only ask the owner the same question.
        throw new CliError("Access was denied in the browser.", "access_denied", ExitCode.failure);
      case "expired_token":
        throw new CliError(LOGIN_AGAIN, "expired_token", ExitCode.unauthorized);
      default:
        throw new CliError(`Login failed: ${body.error}.`, body.error);
    }
  }

  throw new CliError(LOGIN_AGAIN, "expired_token", ExitCode.unauthorized);
}

/** Revokes a token on the server. A token that already doesn’t work is fine. */
async function revoke(apiUrl: string, token: string) {
  await new ApiClient(apiUrl, token).send("DELETE", "/api/cli/session").catch(() => {});
}

export async function login(options: { api?: string; browser: boolean }) {
  const apiUrl = normalizeApiUrl(options.api ?? (await resolveSettings()).apiUrl);
  const client = new ApiClient(apiUrl);
  const device = await client.request<DeviceResponse>("POST", "/api/cli/device", { client_name: deviceName() });
  const interactive = isInteractive();
  const minutes = Math.round(device.expires_in / 60);
  // Open only a page of the site we talk to, never whatever URL the server sends.
  const page = device.verification_uri_complete.startsWith(`${apiUrl}/`) ? device.verification_uri_complete : null;
  if (!page) throw new CliError(`${apiUrl} sent a login page on another site.`, "invalid_response");

  if (interactive) {
    prompts.intro(c.bold(c.accent("surl login")));
    prompts.note(
      [
        `${c.dim("Code")}   ${c.bold(c.accent(device.user_code))}`,
        `${c.dim("Page")}   ${c.underline(page)}`,
        c.dim(`The code works for ${minutes} minutes.`),
      ].join("\n"),
      "Confirm in the browser",
    );
  } else {
    // stderr: an agent shows this to the person, stdout stays clean for --json.
    console.error(`Open ${page} and confirm the code ${device.user_code}. The code works for ${minutes} minutes.`);
  }

  if (options.browser && interactive) {
    await open(page).catch(() => {});
  }

  const spinner = interactive ? prompts.spinner() : null;
  spinner?.start("Waiting for you to allow access");

  let result: { access_token: string; email: string };
  try {
    result = await waitForApproval(client, device);
  } catch (error) {
    spinner?.error(error instanceof Error ? error.message : "Login failed");
    throw error;
  }

  // One computer keeps one token: the old one stops working.
  const previous = await readConfig();
  if (previous.token && previous.apiUrl && normalizeApiUrl(previous.apiUrl) === apiUrl) {
    await revoke(apiUrl, previous.token);
  }
  await writeConfig({ apiUrl, token: result.access_token, email: result.email });
  spinner?.stop("Access allowed");

  if (output.json) {
    printJson({ email: result.email, apiUrl });
  } else if (interactive) {
    prompts.outro(`Logged in as ${c.bold(result.email)}. Try ${c.accent("surl add <url>")}.`);
  } else {
    success(`Logged in as ${result.email}`);
  }
}

/** Revokes and forgets the saved token. A token from SURL_TOKEN is not touched: it isn’t ours to revoke. */
export async function logout() {
  const config = await readConfig();
  if (config.token && config.apiUrl) await revoke(normalizeApiUrl(config.apiUrl), config.token);
  await clearConfig();

  if (output.json) printJson({ loggedOut: true });
  else success("Logged out");
}

export async function whoami() {
  const client = await ApiClient.authenticated();
  const { email } = await client.request<{ email: string }>("GET", "/api/me");

  if (output.json) printJson({ email, apiUrl: client.baseUrl });
  else info(`Logged in to ${c.underline(client.baseUrl)} as ${c.bold(email)}`);
}
