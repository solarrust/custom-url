import { isAllowedEmail } from "./auth";
import { verifyToken } from "./cli-auth";
import { getBaseUrl } from "./base-url";
import type { LinkView } from "./links";

/** The JSON shape of one link in the API. */
export type ApiLink = LinkView & { shortUrl: string };

export type ApiErrorCode =
  | "unauthorized"
  | "invalid_request"
  | "invalid_url"
  | "invalid_slug"
  | "slug_taken"
  | "url_exists"
  | "invalid_limit"
  | "too_many_requests"
  | "not_found";

export type ApiErrorBody = { error: { code: ApiErrorCode; message: string } };

export function apiError(status: number, code: ApiErrorCode, message: string) {
  return Response.json({ error: { code, message } } satisfies ApiErrorBody, { status });
}

export function bearerToken(request: Request): string | null {
  const match = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

/** The owner behind the request’s bearer token, or `null`. */
export async function authenticate(request: Request): Promise<{ email: string } | null> {
  const token = bearerToken(request);
  if (!token) {
    return null;
  }

  const owner = await verifyToken(token);
  // Re-check the email: the owner may change ALLOWED_EMAIL after issuing tokens.
  return owner && isAllowedEmail(owner.email) ? owner : null;
}

export const unauthorized = () =>
  apiError(401, "unauthorized", "Log in first: run surl login.");

export async function toApiLink(link: LinkView): Promise<ApiLink> {
  return { ...link, shortUrl: `${await getBaseUrl()}/${link.slug}` };
}
