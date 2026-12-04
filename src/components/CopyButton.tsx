"use client";

import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { announce } from "@/lib/announce";

type Status = "idle" | "copied" | "failed";

const LABELS: Record<Exclude<Status, "idle">, string> = {
  copied: "Copied",
  failed: "Couldn’t copy. Select the link and copy it by hand.",
};

export function CopyButton({ value }: { value: string }) {
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), status === "failed" ? 4000 : 2000);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    let next: Status;
    try {
      await navigator.clipboard.writeText(value);
      next = "copied";
    } catch (error) {
      console.error("Failed to copy", error);
      next = "failed";
    }
    setStatus(next);
    announce(LABELS[next]);
  }

  const Icon = status === "copied" ? Check : status === "failed" ? X : Copy;
  const color = status === "copied" ? "text-success" : status === "failed" ? "text-error" : "text-base-content/70";

  return (
    <button
      type="button"
      onClick={copy}
      className={`btn btn-ghost btn-sm btn-square shrink-0 ${color}`}
      aria-label={status === "idle" ? `Copy ${value}` : LABELS[status]}
      title={status === "idle" ? "Copy" : LABELS[status]}
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}
