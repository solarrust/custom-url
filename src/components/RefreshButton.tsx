"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

/** Re-renders the page on the server to pick up fresh visit counts. */
export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={isPending}
      className="btn btn-ghost btn-sm btn-square"
      aria-label="Refresh"
      title="Refresh"
    >
      <RefreshCw size={16} className={isPending ? "animate-spin" : undefined} aria-hidden />
    </button>
  );
}
