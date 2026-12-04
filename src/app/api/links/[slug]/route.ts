import { apiError, authenticate, toApiLink, unauthorized } from "@/lib/api";
import { deleteLinkBySlug, getLink } from "@/lib/links";

const notFound = (slug: string) => apiError(404, "not_found", `No link “${slug}”.`);

export async function GET(request: Request, { params }: RouteContext<"/api/links/[slug]">) {
  if (!(await authenticate(request))) return unauthorized();

  const { slug } = await params;
  const link = await getLink(slug);
  return link ? Response.json({ link: await toApiLink(link) }) : notFound(slug);
}

export async function DELETE(request: Request, { params }: RouteContext<"/api/links/[slug]">) {
  if (!(await authenticate(request))) return unauthorized();

  const { slug } = await params;
  return (await deleteLinkBySlug(slug)) ? new Response(null, { status: 204 }) : notFound(slug);
}
