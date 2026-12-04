"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

/** Re-renders the page on the server to pick up fresh visit counts. */
export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const button = useRef<HTMLButtonElement>(null);
  const wasPending = useRef(false);

  // The button is disabled during the refresh and drops focus to <body>: give it back.
  useEffect(() => {
    if (wasPending.current && !isPending && document.activeElement === document.body) {
      button.current?.focus();
    }
    wasPending.current = isPending;
  }, [isPending]);

  return (
    <button
      ref={button}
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
