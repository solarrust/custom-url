import { auth0 } from "./auth0";

type Claims = { email?: string; email_verified?: boolean } | null | undefined;

export type Viewer =
  | { status: "guest" }
  | { status: "forbidden"; email: string | null }
  | { status: "owner"; email: string; picture: string | null };

export function isAllowedEmail(email: string | null | undefined): boolean {
  const allowed = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  return Boolean(allowed && email?.trim().toLowerCase() === allowed);
}

/** Only one verified address may manage links. */
export function isOwner(user: Claims): user is { email: string; email_verified: true } {
  return user?.email_verified === true && isAllowedEmail(user.email);
}

export async function getViewer(): Promise<Viewer> {
  const session = await auth0.getSession();
  const user = session?.user;

  if (!user) {
    return { status: "guest" };
  }

  if (!isOwner(user)) {
    return { status: "forbidden", email: user.email ?? null };
  }

  return {
    status: "owner",
    email: user.email,
    picture: user.picture ?? null,
  };
}

/** Use at the top of every server action: actions are public HTTP endpoints. */
export async function hasOwnerSession(): Promise<boolean> {
  const session = await auth0.getSession();
  return isOwner(session?.user);
}
