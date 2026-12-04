import type { ApiErrorBody, ApiLink } from "../../src/lib/api.ts";
import { CliError, ExitCode } from "./errors.ts";
import { resolveSettings } from "./config.ts";
import pkg from "../package.json" with { type: "json" };

export type { ApiLink };

const STATUS_EXIT_CODES: Record<number, number> = {
  400: ExitCode.usage,
  401: ExitCode.unauthorized,
  404: ExitCode.notFound,
  409: ExitCode.conflict,
};

export class ApiClient {
  readonly baseUrl: string;
  readonly #token: string | null;

  constructor(baseUrl: string, token: string | null = null) {
    this.baseUrl = baseUrl;
    this.#token = token;
  }

  /** A client with the saved token. Fails with a hint when nobody is logged in. */
  static async authenticated(): Promise<ApiClient> {
    const { apiUrl, token } = await resolveSettings();
    if (!token) {
      throw new CliError("You are not logged in. Run surl login.", "unauthorized", ExitCode.unauthorized);
    }
    return new ApiClient(apiUrl, token);
  }

  /** Sends a request and returns the raw response: for endpoints with their own error format. */
  async send(method: string, path: string, body?: unknown): Promise<Response> {
    const headers: Record<string, string> = { "user-agent": `surl/${pkg.version}`, accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (this.#token) headers.authorization = `Bearer ${this.#token}`;

    try {
      return await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        // The API never redirects. A redirect means a wrong --api URL: don’t follow it with the token.
        redirect: "manual",
      });
    } catch {
      throw new CliError(`Can’t reach ${this.baseUrl}. Check your connection.`, "network_error");
    }
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.send(method, path, body);

    if (response.ok) {
      return (response.status === 204 ? undefined : await response.json()) as T;
    }

    const payload = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new CliError(
      payload?.error?.message ?? `The server answered ${response.status}.`,
      payload?.error?.code ?? "http_error",
      STATUS_EXIT_CODES[response.status] ?? ExitCode.failure,
    );
  }
}
