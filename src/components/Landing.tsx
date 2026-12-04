import { LogIn } from "lucide-react";
import { CenteredCard } from "./CenteredCard";

export function Landing() {
  return (
    <CenteredCard
      title="Short URL"
      description="A personal link shortener. Short links work for everyone, managing them needs a login."
    >
      {/* A plain link: /auth/login is handled by the Auth0 proxy, not by the Next.js router. */}
      <a href="/auth/login" className="btn btn-primary">
        <LogIn size={18} aria-hidden />
        Log in
      </a>
    </CenteredCard>
  );
}
