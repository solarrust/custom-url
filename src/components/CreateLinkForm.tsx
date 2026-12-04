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

  // Move focus to the field that needs fixing.
  useEffect(() => {
    if (state.status !== "error") return;
    if (state.field === "url") urlInput.current?.focus();
    if (state.field === "slug") slugInput.current?.focus();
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
            Custom ending <span className="font-normal text-base-content/60">(optional)</span>
          </label>
          <label className={`input w-full max-w-full min-w-0 gap-0 ${slugError ? "input-error" : ""}`}>
            {/* A long host (preview deployments) is cut so the field keeps room for typing. */}
            <span className="text-base-content/60 font-mono text-sm select-none truncate max-w-36" title={`${host}/`} aria-hidden>
              {host}/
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

        <button type="submit" className="btn btn-primary md:mt-6" disabled={isPending}>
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
