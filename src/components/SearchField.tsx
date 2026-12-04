"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { Search } from "lucide-react";

export function SearchField() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const search = useDebouncedCallback((term: string) => {
    const params = new URLSearchParams(searchParams);
    if (term.trim()) {
      params.set("q", term.trim());
    } else {
      params.delete("q");
    }

    const queryString = params.toString();
    startTransition(() => {
      router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
    });
  }, 300);

  return (
    <label className="input input-sm flex-1 sm:w-64 sm:flex-none">
      {isPending ? (
        <span className="loading loading-spinner loading-xs opacity-60" aria-hidden />
      ) : (
        <Search size={16} className="opacity-60" aria-hidden />
      )}
      <span className="sr-only">Search links</span>
      <input
        type="search"
        placeholder="Search links"
        defaultValue={searchParams.get("q") ?? ""}
        onChange={(event) => search(event.target.value)}
      />
    </label>
  );
}
