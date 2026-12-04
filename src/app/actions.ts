"use server";

import { refresh } from "next/cache";
import { hasOwnerSession } from "@/lib/auth";
import { getBaseUrl } from "@/lib/base-url";
import { createLink, deleteLink } from "@/lib/links";
import { parseSlug, parseTargetUrl } from "@/lib/validation";

export type CreateLinkState =
  | { status: "idle" }
  | { status: "success"; message: string; slug: string }
  | {
      status: "error";
      message: string;
      field?: "url" | "slug";
      values: { url: string; slug: string };
    };

const SESSION_EXPIRED = "Your session has expired. Log in again.";
const UNEXPECTED = "Something went wrong. Try again.";

export async function createLinkAction(
  _previous: CreateLinkState,
  formData: FormData,
): Promise<CreateLinkState> {
  const values = {
    url: String(formData.get("url") ?? ""),
    slug: String(formData.get("slug") ?? ""),
  };

  if (!(await hasOwnerSession())) {
    return { status: "error", message: SESSION_EXPIRED, values };
  }

  const url = parseTargetUrl(values.url, new URL(await getBaseUrl()).host);
  if (!url.ok) {
    return { status: "error", field: "url", message: url.error, values };
  }

  const slug = parseSlug(values.slug);
  if (!slug.ok) {
    return { status: "error", field: "slug", message: slug.error, values };
  }

  try {
    const result = await createLink(url.value, slug.value);

    if (result.status === "slug-taken") {
      return {
        status: "error",
        field: "slug",
        message: `“${result.slug}” is already taken.`,
        values,
      };
    }

    // Same rule as the API: the URL has a link under another ending, so the typed one would not exist.
    if (result.status === "exists" && slug.value && result.slug !== slug.value) {
      return {
        status: "error",
        field: "slug",
        message: `This URL already has the short link /${result.slug}.`,
        values,
      };
    }

    refresh(); // Re-renders the dashboard with the new link.
    return {
      status: "success",
      slug: result.slug,
      message: result.status === "created" ? "Short link is ready" : "This URL already has a short link",
    };
  } catch (error) {
    console.error("Failed to create a short link", error);
    return { status: "error", message: UNEXPECTED, values };
  }
}

export type DeleteLinkResult = { ok: true } | { ok: false; message: string };

export async function deleteLinkAction(id: string): Promise<DeleteLinkResult> {
  if (!(await hasOwnerSession())) {
    return { ok: false, message: SESSION_EXPIRED };
  }

  try {
    const deleted = await deleteLink(id);
    refresh();
    return deleted ? { ok: true } : { ok: false, message: "This link is already gone." };
  } catch (error) {
    console.error("Failed to delete a short link", error);
    return { ok: false, message: UNEXPECTED };
  }
}
