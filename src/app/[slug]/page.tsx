import { notFound, redirect } from "next/navigation";
import { trackVisit } from "@/lib/links";

export default async function ShortLinkRedirect({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  // Page params arrive percent-encoded. Older links may have non-ASCII endings like `/привет`.
  let key = slug;
  try {
    key = decodeURIComponent(slug);
  } catch {
    // A malformed escape can’t match any link: look it up as is.
  }
  const target = await trackVisit(key);

  if (!target) {
    notFound();
  }

  redirect(target);
}
