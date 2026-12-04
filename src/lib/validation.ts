export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const fail = (error: string): Parsed<never> => ({ ok: false, error });

export const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/** Paths the app itself uses: a short link must not hide them. */
const RESERVED_SLUGS = new Set(["api", "auth", "cli", "_next"]);

/**
 * Turns user input into an absolute http(s) URL.
 * Adds `https://` when the scheme is missing: `example.com` → `https://example.com/`.
 */
export function parseTargetUrl(input: string): Parsed<string> {
  const trimmed = input.trim();
  if (!trimmed) {
    return fail("Enter a URL.");
  }

  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return fail("This doesn’t look like a URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return fail("Only http and https links are supported.");
  }

  if (!url.hostname.includes(".")) {
    return fail("Add a domain, for example example.com.");
  }

  return ok(url.href);
}

/**
 * Validates an optional custom slug. An empty value means “generate one for me”.
 * A leading slash is allowed and dropped: `/talk` → `talk`.
 */
export function parseSlug(input: string): Parsed<string | null> {
  const slug = input.trim().replace(/^\/+/, "");
  if (!slug) {
    return ok(null);
  }

  if (!SLUG_PATTERN.test(slug)) {
    return fail("Use up to 64 letters, digits, “-” or “_”.");
  }

  if (RESERVED_SLUGS.has(slug.toLowerCase())) {
    return fail(`“${slug}” is reserved. Pick another one.`);
  }

  return ok(slug);
}

const SORT_OPTIONS = ["newest", "visits-desc", "visits-asc"] as const;
export type LinkSort = (typeof SORT_OPTIONS)[number];

export function parseSort(value: unknown): LinkSort {
  return SORT_OPTIONS.find((option) => option === value) ?? "newest";
}
