import { ANNOUNCER_ID } from "@/lib/announce";
import { getBaseUrl } from "@/lib/base-url";
import { listLinks } from "@/lib/links";
import type { LinkSort } from "@/lib/validation";
import type { Viewer } from "@/lib/auth";
import { CreateLinkForm } from "./CreateLinkForm";
import { Header } from "./Header";
import { LinksTable, SortByVisits } from "./LinksTable";
import { RefreshButton } from "./RefreshButton";
import { SearchField } from "./SearchField";

type Props = {
  viewer: Extract<Viewer, { status: "owner" }>;
  query: string;
  sort: LinkSort;
};

function searchSummary(count: number, query: string): string {
  if (count === 0) return `No links match “${query}”.`;
  return `${count} ${count === 1 ? "link matches" : "links match"} “${query}”.`;
}

export async function Dashboard({ viewer, query, sort }: Props) {
  const [links, baseUrl] = await Promise.all([listLinks({ query, sort }), getBaseUrl()]);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6">
      <Header viewer={viewer} />

      <main className="grid grid-cols-[minmax(0,1fr)] gap-8 pb-8">
        <section aria-labelledby="create-heading" className="card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body gap-4">
            <h2 id="create-heading" className="card-title text-lg">
              Shorten a link
            </h2>
            <CreateLinkForm baseUrl={baseUrl} />
          </div>
        </section>

        <section aria-labelledby="links-heading" className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="links-heading" tabIndex={-1} className="text-lg font-semibold mr-auto focus:outline-none">
              Your links <span className="badge badge-sm badge-soft badge-primary align-middle ml-1">{links.length}</span>
            </h2>
            <div className="flex items-center gap-2 max-sm:w-full">
              <SearchField />
              {/* The table header with sorting is hidden on narrow screens. */}
              <SortByVisits query={query} sort={sort} className="btn btn-ghost btn-sm md:hidden" describe />
              <RefreshButton />
            </div>
          </div>

          <LinksTable links={links} baseUrl={baseUrl} query={query} sort={sort} />
        </section>

        {/* Screen readers hear search results here after each new query. */}
        <p role="status" className="sr-only">
          {query ? searchSummary(links.length, query) : null}
        </p>
        {/* Filled by announce(): copy and delete results. */}
        <p id={ANNOUNCER_ID} role="status" className="sr-only" />
      </main>
    </div>
  );
}
