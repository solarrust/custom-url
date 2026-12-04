import { LogOut } from "lucide-react";
import { CenteredCard } from "./CenteredCard";

export function AccessDenied({ email }: { email: string | null }) {
  return (
    <CenteredCard
      title="Access denied"
      description={
        <>
          <p>Only the owner can manage links here.</p>
          {email ? <p className="text-sm mt-1">You are logged in as {email}.</p> : null}
        </>
      }
    >
      <a href="/auth/logout" className="btn btn-outline">
        <LogOut size={18} aria-hidden />
        Log out
      </a>
    </CenteredCard>
  );
}
