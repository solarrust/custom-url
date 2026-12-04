"use client";

import { useActionState, useEffect, useRef } from "react";
import { CircleCheck, Link2 } from "lucide-react";
import { createLinkAction, type CreateLinkState } from "@/app/actions";
import { CopyButton } from "./CopyButton";

const initialState: CreateLinkState = { status: "idle" };

export function CreateLinkForm({ baseUrl }: { baseUrl: string }) {
  const [state, formAction, isPending] = useActionState(createLinkAction, initialState);
  const host = new URL(baseUrl).host;

  // React resets the form after the action. On error we put the typed values back.
  const values = state.status === "error" ? state.values : { url: "", slug: "" };
  const urlError = state.status === "error" && state.field === "url" ? state.message : null;
  const slugError = state.status === "error" && state.field === "slug" ? state.message : null;
  const formError = state.status === "error" && !state.field ? state.message : null;

  const urlInput = useRef<HTMLInputElement>(null);
  const slugInput = useRef<HTMLInputElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);

  // The submit button is disabled while pending and drops focus. Put it where the next step is:
  // the field that needs fixing, the empty form after success, or the button after a general error.
  useEffect(() => {
    if (state.status === "idle") return;
    if (state.status === "success") urlInput.current?.focus();
    else if (state.field === "url") urlInput.current?.focus();
    else if (state.field === "slug") slugInput.current?.focus();
    else submitButton.current?.focus();
  }, [state]);

  return (
    <div className="grid gap-4">
      <form action={formAction} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] md:items-start" noValidate>
        <div className="grid gap-1">
          <label htmlFor="url" className="text-sm font-medium">
            Long URL
          </label>
          <input
            ref={urlInput}
            id="url"
            name="url"
            type="text"
            inputMode="url"
            autoComplete="off"
            placeholder="https://example.com/very/long/path"
            defaultValue={values.url}
            required
            aria-invalid={urlError ? true : undefined}
            aria-describedby={urlError ? "url-error" : undefined}
            className={`input w-full ${urlError ? "input-error" : ""}`}
          />
          {urlError ? (
            <p id="url-error" className="text-sm text-error">
              {urlError}
            </p>
          ) : null}
        </div>

        <div className="grid gap-1">
          <label htmlFor="slug" className="text-sm font-medium">
            Custom ending <span className="font-normal text-base-content/70">(optional)</span>
          </label>
          <label className={`input w-full max-w-full min-w-0 gap-0 ${slugError ? "input-error" : ""}`}>
            <span className="text-base-content/40 font-mono select-none" aria-hidden>
              /
            </span>
            <input
              ref={slugInput}
              id="slug"
              name="slug"
              type="text"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="my-talk"
              defaultValue={values.slug}
              aria-invalid={slugError ? true : undefined}
              aria-describedby={slugError ? "slug-error" : undefined}
              className="font-mono min-w-0 flex-1"
            />
          </label>
          {slugError ? (
            <p id="slug-error" className="text-sm text-error">
              {slugError}
            </p>
          ) : null}
        </div>

        <button ref={submitButton} type="submit" className="btn btn-primary md:mt-6" disabled={isPending}>
          {isPending ? <span className="loading loading-spinner loading-sm" aria-hidden /> : <Link2 size={18} aria-hidden />}
          {isPending ? "Shortening…" : "Shorten"}
        </button>
      </form>

      {/* The status region stays in the DOM so screen readers announce new messages. */}
      <div role="status">
        {state.status === "success" ? (
          <div className="alert alert-success alert-soft">
            <CircleCheck size={18} aria-hidden />
            <span className="inline-flex flex-wrap items-center gap-x-1">
              {state.message}:{" "}
              <a href={`/${state.slug}`} target="_blank" rel="noreferrer" className="link font-mono font-medium break-all">
                {host}/{state.slug}
              </a>
              <CopyButton value={`${baseUrl}/${state.slug}`} />
            </span>
          </div>
        ) : null}
      </div>
      {formError ? (
        <div role="alert" className="alert alert-error alert-soft">
          {formError}
        </div>
      ) : null}
    </div>
  );
}
