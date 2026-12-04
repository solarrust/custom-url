"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteLinkAction } from "@/app/actions";
import { announce } from "@/lib/announce";

/** Deletes in two clicks: the first one asks for confirmation. */
export function DeleteButton({ id, label }: { id: string; label: string }) {
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => {
      // Don’t pull the confirmation away from a keyboard or screen reader user: blur disarms it.
      if (document.activeElement !== button.current) setArmed(false);
    }, 4000);
    return () => clearTimeout(timer);
  }, [armed]);

  // The button is disabled while deleting and loses focus. Give it back with the error.
  useEffect(() => {
    if (error) button.current?.focus();
  }, [error]);

  function handleClick() {
    if (!armed) {
      setError(null);
      setArmed(true);
      return;
    }

    startTransition(async () => {
      const result = await deleteLinkAction(id);
      setArmed(false);

      if (result.ok) {
        // The row disappears with this button: keep keyboard focus inside the list.
        document.getElementById("links-heading")?.focus();
        announce(`Deleted ${label}`);
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <div
      className={error ? "tooltip tooltip-open tooltip-left tooltip-error" : undefined}
      data-tip={error ?? undefined}
    >
      <button
        ref={button}
        type="button"
        onClick={handleClick}
        onBlur={() => setArmed(false)}
        disabled={isPending}
        aria-busy={isPending}
        className={
          armed
            ? "btn btn-soft btn-error btn-sm"
            : `btn btn-ghost btn-sm btn-square ${error ? "text-error" : "text-base-content/50 hover:text-error"}`
        }
        aria-label={armed ? `Delete? Confirm deleting ${label}` : `Delete ${label}`}
        title={armed || error ? undefined : "Delete"}
      >
        {isPending ? (
          <span className="loading loading-spinner loading-xs" aria-hidden />
        ) : armed ? (
          "Delete?"
        ) : (
          <Trash2 size={16} aria-hidden />
        )}
      </button>
      {error ? (
        <span role="alert" className="sr-only">
          {error}
        </span>
      ) : null}
    </div>
  );
}
