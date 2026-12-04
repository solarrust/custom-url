// @vitest-environment node
import { describe, expect, it } from "vitest";
import { setupMemoryDatabase } from "@/test/memory-db";
import { Link } from "./link-model";
import { createLink, deleteLink, deleteLinkBySlug, getLink, listLinks, trackVisit } from "./links";

setupMemoryDatabase();

describe("createLink", () => {
  it("saves a link with a custom slug", async () => {
    await expect(createLink("https://example.com/", "talk")).resolves.toEqual({ status: "created", slug: "talk" });

    const saved = await Link.findOne({ originalUrl: "https://example.com/" }).lean();
    expect(saved?.shortUrl).toBe("/talk");
  });

  it("generates a readable slug when none is given", async () => {
    const result = await createLink("https://example.com/", null);
    expect(result.status).toBe("created");
    expect(result.slug).toMatch(/^[2-9a-km-z]{6}$/);
  });

  it("returns the existing slug for a repeated URL", async () => {
    await createLink("https://example.com/", "first");
    await expect(createLink("https://example.com/", "second")).resolves.toEqual({ status: "exists", slug: "first" });
  });

  it("reports a taken slug", async () => {
    await createLink("https://example.com/", "talk");
    await expect(createLink("https://example.org/", "talk")).resolves.toEqual({ status: "slug-taken", slug: "talk" });
  });
});

describe("listLinks", () => {
  beforeEach(async () => {
    await Link.create([
      { originalUrl: "https://alpha.dev/", shortUrl: "/a", visits: 5 },
      { originalUrl: "https://beta.dev/", shortUrl: "/b", visits: 1 },
      { originalUrl: "https://gamma.dev/", shortUrl: "/c", visits: 9 },
    ]);
  });

  it("shows the newest first by default", async () => {
    const links = await listLinks();
    expect(links.map((link) => link.slug)).toEqual(["c", "b", "a"]);
  });

  it("sorts by visits", async () => {
    expect((await listLinks({ sort: "visits-desc" })).map((link) => link.visits)).toEqual([9, 5, 1]);
    expect((await listLinks({ sort: "visits-asc" })).map((link) => link.visits)).toEqual([1, 5, 9]);
  });

  it("searches URLs and slugs without regard to case", async () => {
    expect((await listLinks({ query: "BETA" })).map((link) => link.slug)).toEqual(["b"]);
  });

  it("treats the query as plain text, not a regular expression", async () => {
    await expect(listLinks({ query: ".*" })).resolves.toEqual([]);
  });
});

describe("trackVisit", () => {
  it("counts a visit and returns the target", async () => {
    await createLink("https://example.com/", "talk");

    await expect(trackVisit("talk")).resolves.toBe("https://example.com/");
    await trackVisit("talk");

    const [link] = await listLinks();
    expect(link.visits).toBe(2);
  });

  it("returns null for an unknown slug", async () => {
    await expect(trackVisit("missing")).resolves.toBeNull();
  });

  it("still opens older slugs with characters the form no longer accepts", async () => {
    await Link.create({ originalUrl: "https://example.com/cv.pdf", shortUrl: "/cv.pdf" });
    await expect(trackVisit("cv.pdf")).resolves.toBe("https://example.com/cv.pdf");
  });
});

describe("getLink and deleteLinkBySlug", () => {
  it("finds and deletes by slug", async () => {
    await createLink("https://example.com/", "talk");

    await expect(getLink("talk")).resolves.toMatchObject({ slug: "talk", originalUrl: "https://example.com/" });
    await expect(deleteLinkBySlug("talk")).resolves.toBe(true);
    await expect(getLink("talk")).resolves.toBeNull();
    await expect(deleteLinkBySlug("talk")).resolves.toBe(false);
  });
});

describe("listLinks limit", () => {
  it("returns at most the limit", async () => {
    await createLink("https://a.dev/", "a");
    await createLink("https://b.dev/", "b");
    await expect(listLinks({ limit: 1 })).resolves.toHaveLength(1);
  });
});

describe("deleteLink", () => {
  it("deletes by id", async () => {
    await createLink("https://example.com/", "talk");
    const [link] = await listLinks();

    await expect(deleteLink(link.id)).resolves.toBe(true);
    await expect(listLinks()).resolves.toEqual([]);
  });

  it("ignores malformed ids", async () => {
    await expect(deleteLink("not-an-id")).resolves.toBe(false);
    await expect(deleteLink("twelve-chars")).resolves.toBe(false);
  });
});
