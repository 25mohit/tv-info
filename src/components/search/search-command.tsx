"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Tv, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import type { SearchResults } from "@/lib/data/types";

const EMPTY: SearchResults = { series: [], people: [] };

export function SearchCommand() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.ok) setResults(await res.json());
      } catch {
        // aborted or offline — keep previous results
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    setResults(EMPTY);
    router.push(href);
  };

  // Hide stale results when the query drops below the search threshold.
  const shown = query.trim().length < 2 ? EMPTY : results;
  const hasResults = shown.series.length > 0 || shown.people.length > 0;

  return (
    <>
      {/* Desktop: input-style trigger — search is the primary action here */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 w-full max-w-64 flex-1 cursor-pointer items-center gap-2.5 rounded-lg border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:flex"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate text-left">
          Search series, people…
        </span>
        <kbd className="pointer-events-none inline-flex h-5 shrink-0 select-none items-center gap-1 rounded-sm border bg-background/80 px-1.5 font-sans text-[10px] font-medium leading-none text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
          <span className="text-[11px]">⌘</span>K
        </kbd>
      </button>
      {/* Mobile: icon trigger */}
      <Button
        variant="ghost"
        size="icon"
        className="sm:hidden"
        aria-label="Search"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4.5" aria-hidden />
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search tvinfo"
        description="Search series and people"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search series, people…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
          <CommandEmpty>
            {query.trim().length < 2
              ? "Type at least 2 characters to search."
              : "No results found."}
          </CommandEmpty>

          {shown.series.length > 0 ? (
            <CommandGroup heading="Series">
              {shown.series.map((s) => (
                <CommandItem
                  key={s.id}
                  value={`series-${s.slug}`}
                  onSelect={() => go(`/series/${s.slug}`)}
                >
                  <Tv className="size-4" aria-hidden />
                  <span>{s.title}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {s.firstAirDate?.slice(0, 4)}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {shown.people.length > 0 ? (
            <CommandGroup heading="People">
              {shown.people.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`person-${p.slug}`}
                  onSelect={() => go(`/person/${p.slug}`)}
                >
                  <User className="size-4" aria-hidden />
                  <span>{p.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {hasResults ? (
            <>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem
                  value="see-all"
                  onSelect={() =>
                    go(`/search?q=${encodeURIComponent(query.trim())}`)
                  }
                >
                  <Search className="size-4" aria-hidden />
                  See all results for “{query.trim()}”
                </CommandItem>
              </CommandGroup>
            </>
          ) : null}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
