import { auth0 } from "./lib/auth0";

// Mounts /auth/login, /auth/logout, /auth/callback and keeps the session cookie fresh.
export async function proxy(request: Request) {
  return auth0.middleware(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|fox.svg|sitemap.xml|robots.txt).*)"],
};
