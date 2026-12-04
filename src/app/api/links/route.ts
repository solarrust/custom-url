import { apiError, authenticate, toApiLink, unauthorized } from "@/lib/api";
import { getBaseUrl } from "@/lib/base-url";
import { createLink, getLink, listLinks } from "@/lib/links";
import { parseSlug, parseSort, parseTargetUrl } from "@/lib/validation";

export async function GET(request: Request) {
  if (!(await authenticate(request))) return unauthorized();

  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit");
  if (rawLimit !== null && !/^[1-9]\d*$/.test(rawLimit)) {
    return apiError(400, "invalid_limit", "limit is a whole number above 0.");
  }
  const limit = rawLimit === null ? 0 : Math.min(Number(rawLimit), 1000);
  const links = await listLinks({ query: params.get("q") ?? "", sort: parseSort(params.get("sort")), limit });

  return Response.json({ links: await Promise.all(links.map(toApiLink)) });
}

export async function POST(request: Request) {
  if (!(await authenticate(request))) return unauthorized();

  const body = (await request.json().catch(() => null)) as { url?: unknown; slug?: unknown } | null;
  if (!body || typeof body.url !== "string" || (body.slug != null && typeof body.slug !== "string")) {
    return apiError(400, "invalid_request", "Send JSON: { \"url\": string, \"slug\"?: string }.");
  }

  const url = parseTargetUrl(body.url, new URL(await getBaseUrl()).host);
  if (!url.ok) return apiError(400, "invalid_url", url.error);

  const slug = parseSlug(body.slug ?? "");
  if (!slug.ok) return apiError(400, "invalid_slug", slug.error);

  const result = await createLink(url.value, slug.value);
  if (result.status === "slug-taken") {
    return apiError(409, "slug_taken", `“${result.slug}” is already taken.`);
  }

  // The URL already has a link under another slug: don’t pretend the requested one exists.
  if (result.status === "exists" && slug.value && result.slug !== slug.value) {
    return apiError(409, "url_exists", `This URL already has the short link /${result.slug}.`);
  }

  const link = await getLink(result.slug);
  if (!link) return apiError(404, "not_found", "The link disappeared. Try again.");

  // 201 for a new link, 200 when this URL already had one.
  return Response.json(
    { created: result.status === "created", link: await toApiLink(link) },
    { status: result.status === "created" ? 201 : 200 },
  );
}
