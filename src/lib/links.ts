import { customAlphabet } from "nanoid";
import { isObjectIdOrHexString, type Types } from "mongoose";
import { connectToDatabase } from "./db";
import { Link, type LinkDocument } from "./link-model";
import type { LinkSort } from "./validation";

export type LinkView = {
  id: string;
  slug: string;
  originalUrl: string;
  visits: number;
  createdAt: string;
};

export type CreateLinkResult =
  | { status: "created"; slug: string }
  | { status: "exists"; slug: string }
  | { status: "slug-taken"; slug: string };

// No look-alike characters: 0/O, 1/l/I.
const generateSlug = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 6);
const MAX_ATTEMPTS = 5;

const toPath = (slug: string) => `/${slug}`;
const toSlug = (shortUrl: string) => shortUrl.replace(/^\//, "");
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Links saved before timestamps were enabled have no createdAt.
type LeanLink = Omit<LinkDocument, "createdAt"> & { _id: Types.ObjectId; createdAt?: Date };

function toView(link: LeanLink): LinkView {
  return {
    id: link._id.toString(),
    slug: toSlug(link.shortUrl),
    originalUrl: link.originalUrl,
    visits: link.visits ?? 0,
    createdAt: (link.createdAt ?? link._id.getTimestamp()).toISOString(),
  };
}

function duplicateKey(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    const keyPattern = (error as { keyPattern?: Record<string, unknown> }).keyPattern;
    return Object.keys(keyPattern ?? {})[0] ?? "unknown";
  }
  return null;
}

export async function listLinks({
  query = "",
  sort = "newest",
  limit = 0,
}: { query?: string; sort?: LinkSort; limit?: number } = {}): Promise<LinkView[]> {
  await connectToDatabase();

  const search = query.trim();
  const filter = search
    ? {
        $or: [
          { originalUrl: { $regex: escapeRegExp(search), $options: "i" } },
          { shortUrl: { $regex: escapeRegExp(search), $options: "i" } },
        ],
      }
    : {};

  const order: Record<string, 1 | -1> =
    sort === "visits-desc"
      ? { visits: -1, _id: -1 }
      : sort === "visits-asc"
        ? { visits: 1, _id: -1 }
        : { _id: -1 };

  const links = await Link.find(filter).sort(order).limit(limit).lean<LeanLink[]>();
  return links.map(toView);
}

/**
 * Saves a short link. Expects a URL from `parseTargetUrl` and a slug from `parseSlug`.
 * One URL gets one short link: a repeated URL returns the slug it already has.
 */
export async function createLink(originalUrl: string, slug: string | null): Promise<CreateLinkResult> {
  await connectToDatabase();

  const existing = await Link.findOne({ originalUrl }).lean<LeanLink>();
  if (existing) {
    return { status: "exists", slug: toSlug(existing.shortUrl) };
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = slug ?? generateSlug();
    try {
      await Link.create({ originalUrl, shortUrl: toPath(candidate) });
      return { status: "created", slug: candidate };
    } catch (error) {
      const key = duplicateKey(error);

      if (key === "originalUrl") {
        // Someone saved the same URL a moment ago.
        const saved = await Link.findOne({ originalUrl }).lean<LeanLink>();
        if (saved) return { status: "exists", slug: toSlug(saved.shortUrl) };
      }

      if (key === "shortUrl") {
        if (slug) return { status: "slug-taken", slug };
        continue; // Random slug collided: try another one.
      }

      throw error;
    }
  }

  throw new Error("Could not generate a free slug");
}

export async function getLink(slug: string): Promise<LinkView | null> {
  await connectToDatabase();
  const link = await Link.findOne({ shortUrl: toPath(slug) }).lean<LeanLink>();
  return link ? toView(link) : null;
}

/** Counts a visit and returns where to send the visitor, or `null` for an unknown slug. */
export async function trackVisit(slug: string): Promise<string | null> {
  // No format check here: older links may use characters the form no longer accepts.
  await connectToDatabase();
  const link = await Link.findOneAndUpdate(
    { shortUrl: toPath(slug) },
    { $inc: { visits: 1 } },
    { projection: { originalUrl: 1 } },
  ).lean<Pick<LeanLink, "originalUrl">>();

  return link?.originalUrl ?? null;
}

export async function deleteLinkBySlug(slug: string): Promise<boolean> {
  await connectToDatabase();
  const { deletedCount } = await Link.deleteOne({ shortUrl: toPath(slug) });
  return deletedCount === 1;
}

export async function deleteLink(id: string): Promise<boolean> {
  if (!isObjectIdOrHexString(id)) {
    return false;
  }

  await connectToDatabase();
  const { deletedCount } = await Link.deleteOne({ _id: id });
  return deletedCount === 1;
}
