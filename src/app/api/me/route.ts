import { authenticate, unauthorized } from "@/lib/api";

export async function GET(request: Request) {
  const owner = await authenticate(request);
  return owner ? Response.json({ email: owner.email }) : unauthorized();
}
