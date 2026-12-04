import { pollDeviceAuthorization } from "@/lib/cli-auth";

/** Step 3 of `surl login`: the CLI polls until the owner approves the code. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { device_code?: unknown };
  if (typeof body.device_code !== "string") {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const result = await pollDeviceAuthorization(body.device_code);

  if (result.status !== "approved") {
    // Error names follow RFC 8628, section 3.5.
    return Response.json({ error: result.status }, { status: 400 });
  }

  return Response.json({ access_token: result.token, token_type: "Bearer", email: result.email });
}
