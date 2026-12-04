import { apiError } from "@/lib/api";
import { getBaseUrl } from "@/lib/base-url";
import { formatUserCode, startDeviceAuthorization } from "@/lib/cli-auth";

/** Step 1 of `surl login`: get a code for the browser. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { client_name?: unknown };
  const clientName = typeof body.client_name === "string" ? body.client_name : "";

  // Vercel puts the client address first in x-forwarded-for.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;

  const started = await startDeviceAuthorization(clientName, ip);
  if (!started) return apiError(429, "too_many_requests", "Too many logins are waiting. Try again in a few minutes.");

  const { deviceCode, userCode, expiresIn, interval } = started;
  const verificationUri = `${await getBaseUrl()}/cli`;

  return Response.json({
    device_code: deviceCode,
    user_code: formatUserCode(userCode),
    verification_uri: verificationUri,
    verification_uri_complete: `${verificationUri}?code=${userCode}`,
    expires_in: expiresIn,
    interval,
  });
}
