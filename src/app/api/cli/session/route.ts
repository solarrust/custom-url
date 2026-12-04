import { bearerToken, unauthorized } from "@/lib/api";
import { revokeToken } from "@/lib/cli-auth";

/** `surl logout`: the token stops working. */
export async function DELETE(request: Request) {
  const token = bearerToken(request);
  if (!token || !(await revokeToken(token))) {
    return unauthorized();
  }
  return new Response(null, { status: 204 });
}
