import { headers } from "next/headers";

/** The public origin for short links: APP_BASE_URL, or the host of the current request. */
export async function getBaseUrl(): Promise<string> {
  const configured = process.env.APP_BASE_URL;
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const requestHeaders = await headers();
  // Behind several proxies these headers hold a list: the first value is the client-facing one.
  const first = (name: string) => requestHeaders.get(name)?.split(",")[0].trim();

  const host = first("x-forwarded-host") ?? first("host") ?? "localhost:3000";
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const protocol = first("x-forwarded-proto") ?? (isLocal ? "http" : "https");
  return `${protocol}://${host}`;
}
