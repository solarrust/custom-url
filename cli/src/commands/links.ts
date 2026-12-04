import * as prompts from "@clack/prompts";
import { ApiClient, type ApiLink } from "../api.ts";
import { CliError, ExitCode } from "../errors.ts";
import {
  c,
  copyToClipboard,
  formatDate,
  info,
  isInteractive,
  output,
  printJson,
  printTable,
  stripProtocol,
  success,
} from "../ui.ts";

/**
 * Takes a slug the way people copy it: `talk`, `/talk` or `https://s.alena.rocks/talk`.
 * A full URL counts only on the site the CLI talks to: a destination URL is not a short link.
 */
export function toSlug(input: string, apiUrl: string): string {
  let path = input.trim();
  if (/^https?:\/\//i.test(path)) {
    let url: URL;
    try {
      url = new URL(path);
    } catch {
      throw new CliError(`${input} is not a valid URL.`, "invalid_slug", ExitCode.usage);
    }
    if (url.origin !== new URL(apiUrl).origin) {
      throw new CliError(`${input} is not a short link on ${new URL(apiUrl).host}. Pass the slug.`, "invalid_slug", ExitCode.usage);
    }
    path = url.pathname;
  }

  const slug = path.replace(/^\/+|\/+$/g, "");
  if (!slug) throw new CliError("The slug is empty.", "invalid_slug", ExitCode.usage);
  return slug;
}

export async function add(url: string, slug: string | undefined, options: { copy: boolean }) {
  const client = await ApiClient.authenticated();
  const { created, link } = await client.request<{ created: boolean; link: ApiLink }>("POST", "/api/links", {
    url,
    slug: slug === undefined ? undefined : toSlug(slug, client.baseUrl),
  });

  if (output.json) {
    printJson({ created, link });
    return;
  }

  const copied = options.copy && isInteractive() && (await copyToClipboard(link.shortUrl));
  const message = created ? "Short link is ready" : "This URL already has a short link";
  (created ? success : info)(`${message}${copied ? c.dim(" (copied)") : ""}`);
  console.log(`  ${c.bold(c.accent(link.shortUrl))}`);
  console.log(`  ${c.dim("→")} ${c.dim(link.originalUrl)}`);
}

export async function list(query: string | undefined, options: { sort: string; limit?: string }) {
  if (!["newest", "visits"].includes(options.sort)) {
    throw new CliError("--sort is either newest or visits.", "invalid_option", ExitCode.usage);
  }
  if (options.limit !== undefined && !/^[1-9]\d*$/.test(options.limit)) {
    throw new CliError("--limit is a whole number above 0.", "invalid_option", ExitCode.usage);
  }

  const client = await ApiClient.authenticated();
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (options.sort === "visits") params.set("sort", "visits-desc");
  if (options.limit) params.set("limit", options.limit);

  const { links } = await client.request<{ links: ApiLink[] }>("GET", `/api/links?${params}`);

  if (output.json) {
    printJson({ links });
    return;
  }

  if (links.length === 0) {
    info(query ? `Nothing matches “${query}”.` : `No links yet. Create one: ${c.accent("surl add <url>")}`);
    return;
  }

  printTable(
    [
      { title: "SLUG", color: c.accent, max: 24 },
      { title: "VISITS", align: "right" },
      { title: "CREATED", color: c.dim },
      { title: "DESTINATION", flexible: true },
    ],
    links.map((link) => [link.slug, String(link.visits), formatDate(link.createdAt), stripProtocol(link.originalUrl)]),
  );
}

export async function show(input: string) {
  const client = await ApiClient.authenticated();
  const slug = toSlug(input, client.baseUrl);
  const { link } = await client.request<{ link: ApiLink }>("GET", `/api/links/${encodeURIComponent(slug)}`);

  if (output.json) {
    printJson({ link });
    return;
  }

  const rows: [string, string][] = [
    ["Short link", c.bold(c.accent(link.shortUrl))],
    ["Destination", link.originalUrl],
    ["Visits", String(link.visits)],
    ["Created", formatDate(link.createdAt)],
  ];
  for (const [label, value] of rows) console.log(`${c.dim(label.padEnd(12))}${value}`);
}

export async function remove(input: string, options: { yes: boolean }) {
  const client = await ApiClient.authenticated();
  const slug = toSlug(input, client.baseUrl);
  if (!options.yes) {
    if (!isInteractive()) {
      throw new CliError("Add --yes to delete without a question.", "confirmation_required", ExitCode.usage);
    }

    const confirmed = await prompts.confirm({ message: `Delete ${c.accent(`/${slug}`)}? It can’t be undone.`, initialValue: false });
    if (prompts.isCancel(confirmed) || !confirmed) {
      info("Nothing deleted");
      return;
    }
  }

  await client.request("DELETE", `/api/links/${encodeURIComponent(slug)}`);

  if (output.json) printJson({ deleted: slug });
  else success(`Deleted /${slug}`);
}
