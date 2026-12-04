import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { LinkView } from "@/lib/links";
import type { LinkSort } from "@/lib/validation";
import { CopyButton } from "./CopyButton";
import { DeleteButton } from "./DeleteButton";

type Props = {
  links: LinkView[];
  baseUrl: string;
  query: string;
  sort: LinkSort;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

// Clicking “Visits” cycles: most visited → least visited → newest first.
const NEXT_SORT: Record<LinkSort, LinkSort> = {
  newest: "visits-desc",
  "visits-desc": "visits-asc",
  "visits-asc": "newest",
};

export function SortByVisits({ query, sort, className }: { query: string; sort: LinkSort; className?: string }) {
  const next = NEXT_SORT[sort];
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (next !== "newest") params.set("sort", next);
  const href = params.size ? `/?${params}` : "/";

  const Icon = sort === "visits-desc" ? ArrowDown : sort === "visits-asc" ? ArrowUp : ArrowUpDown;

  return (
    <Link href={href} replace scroll={false} className={className ?? "inline-flex items-center gap-1 hover:text-base-content"}>
      Visits
      <Icon size={14} aria-hidden className={sort === "newest" ? "opacity-50" : undefined} />
    </Link>
  );
}

function EmptyState({ query }: { query: string }) {
  return (
    <div className="card bg-base-100 border border-dashed border-base-300">
      <div className="card-body items-center text-center text-base-content/70 py-12">
        {query ? (
          <p>
            Nothing matches <q className="font-medium text-base-content">{query}</q>.
          </p>
        ) : (
          <p>No links yet. Shorten your first one above.</p>
        )}
      </div>
    </div>
  );
}

export function LinksTable({ links, baseUrl, query, sort }: Props) {
  if (links.length === 0) {
    return <EmptyState query={query} />;
  }

  const host = new URL(baseUrl).host;
  const ariaSort = sort === "visits-desc" ? "descending" : sort === "visits-asc" ? "ascending" : undefined;

  return (
    <div className="card bg-base-100 border border-base-300 shadow-sm overflow-hidden">
      <table className="table md:[&_:is(th,td):first-child]:ps-6 md:[&_:is(th,td):last-child]:pe-6">
        <thead className="max-md:hidden">
          <tr>
            <th scope="col">Short link</th>
            <th scope="col">Destination</th>
            <th scope="col" className="text-end md:pe-10" aria-sort={ariaSort}>
              <SortByVisits query={query} sort={sort} />
            </th>
            <th scope="col">Created</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {links.map((link) => (
            <tr
              key={link.id}
              className="hover:bg-base-200/60 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-center max-md:gap-x-2 max-md:py-2 max-md:border-b max-md:border-base-content/5 max-md:last:border-b-0 max-md:[&>td]:border-0 max-md:[&>td]:py-1"
            >
              <td>
                <div className="flex items-center gap-1">
                  <a
                    href={`/${link.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="link link-hover link-primary font-mono font-medium whitespace-nowrap"
                  >
                    <span className="text-base-content/50 max-lg:hidden">{host}/</span>
                    {link.slug}
                  </a>
                  <CopyButton value={`${baseUrl}/${link.slug}`} />
                </div>
              </td>
              <td className="max-md:row-start-2 max-md:col-start-1 md:max-w-xs">
                <a
                  href={link.originalUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={link.originalUrl}
                  className="link link-hover block truncate text-base-content/80"
                >
                  {link.originalUrl.replace(/^https?:\/\//, "")}
                </a>
              </td>
              <td className="text-end md:pe-10 tabular-nums font-medium max-md:row-start-1 max-md:col-start-2 max-md:text-sm max-md:font-normal max-md:text-base-content/70">
                {link.visits}
                <span className="md:hidden"> {link.visits === 1 ? "visit" : "visits"}</span>
              </td>
              <td className="text-base-content/60 text-sm whitespace-nowrap max-md:hidden">
                <time dateTime={link.createdAt}>{dateFormat.format(new Date(link.createdAt))}</time>
              </td>
              <td className="text-end md:w-24 max-md:row-start-2 max-md:col-start-2">
                <DeleteButton id={link.id} label={link.slug} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
