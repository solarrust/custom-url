import { notFound, redirect } from "next/navigation";
import { trackVisit } from "@/lib/links";

export default async function ShortLinkRedirect({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const target = await trackVisit(slug);

  if (!target) {
    notFound();
  }

  redirect(target);
}
