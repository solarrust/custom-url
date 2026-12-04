import { LogOut } from "lucide-react";
import type { Viewer } from "@/lib/auth";
import { Fox } from "./Fox";

export function Header({ viewer }: { viewer: Extract<Viewer, { status: "owner" }> }) {
  return (
    <header className="flex items-center gap-3 py-6 sm:py-8">
      <Fox size={40} />
      <h1 className="text-xl font-semibold tracking-tight mr-auto">Short URL</h1>

      <span className="text-sm text-base-content/70 max-sm:hidden">{viewer.email}</span>
      {viewer.picture ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatars come from many hosts
        <img src={viewer.picture} alt="" width={32} height={32} className="rounded-full size-8" />
      ) : null}
      <a href="/auth/logout" className="btn btn-ghost btn-sm">
        <LogOut size={16} aria-hidden />
        Log out
      </a>
    </header>
  );
}
