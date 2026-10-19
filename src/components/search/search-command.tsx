"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Film, LoaderCircle, Search, Star, Tv, User } from "lucide-react";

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
import type { SearchResults, TrendingContentItem } from "@/lib/data/types";
import { movieUrl, personUrl, seriesUrl } from "@/lib/entity-url";

const EMPTY: SearchResults = { series: [], people: [], movies: [] };
const subscribeToPlatform = () => () => {};
const isApplePlatform = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
const serverApplePlatform = () => true;

function randomSuggestions(items: TrendingContentItem[]) {
  const shuffle = (values: TrendingContentItem[]) => {
    const shuffled = [...values];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swapWith = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapWith]] = [shuffled[swapWith], shuffled[index]];
    }
    return shuffled;
  };
  const selected = (["series", "movie", "person"] as const).flatMap((type) =>
    shuffle(items.filter((item) => item.entityType === type)).slice(0, 2),
  );
  const selectedKeys = new Set(selected.map((item) => `${item.entityType}:${item.id}`));
  const remaining = shuffle(items.filter((item) => !selectedKeys.has(`${item.entityType}:${item.id}`)));
  const combined = [...selected, ...remaining].slice(0, 6);
  for (let index = combined.length - 1; index > 0; index--) {
    const swapWith = Math.floor(Math.random() * (index + 1));
    [combined[index], combined[swapWith]] = [combined[swapWith], combined[index]];
  }
  return combined;
}

function suggestionUrl(item: TrendingContentItem) {
  if (item.entityType === "series") return seriesUrl(item);
  if (item.entityType === "movie") return movieUrl(item);
  return personUrl(item);
}

export function SearchCommand({ initialSuggestions }: { initialSuggestions: TrendingContentItem[] }) {
  const router = useRouter();
  const usesCommandKey = useSyncExternalStore(
    subscribeToPlatform,
    isApplePlatform,
    serverApplePlatform,
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState(() => initialSuggestions.slice(0, 6));

  const changeOpen = (next: boolean) => {
    if (next) setSuggestions(randomSuggestions(initialSuggestions));
    setOpen(next);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (open) setOpen(false);
        else {
          setSuggestions(randomSuggestions(initialSuggestions));
          setOpen(true);
        }
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [initialSuggestions, open]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&external=1`, {
          signal: controller.signal,
        });
        if (res.ok) setResults(await res.json());
      } catch {
        // aborted or offline — keep previous results
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    setResults(EMPTY);
    setLoading(false);
    router.push(href);
  };

  // Hide stale results when the query drops below the search threshold.
  const shown = query.trim().length < 2 ? EMPTY : results;
  const hasResults = shown.series.length > 0 || shown.people.length > 0 || shown.movies.length > 0;

  return (
    <>
      {/* Desktop: input-style trigger — search is the primary action here */}
      <button
        type="button"
        onClick={() => changeOpen(true)}
        className="hidden h-9 w-full max-w-sm flex-1 cursor-pointer items-center gap-2.5 rounded-lg border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:flex lg:max-w-md"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate text-left">
          Search series, movies, people…
        </span>
        <kbd className="pointer-events-none inline-flex h-5 shrink-0 select-none items-center gap-1 rounded-sm border bg-background/80 px-1.5 font-sans text-[10px] font-medium leading-none text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
          <span className={usesCommandKey ? "text-[11px]" : "text-[9px]"}>
            {usesCommandKey ? "⌘" : "Ctrl"}
          </span>
          K
        </kbd>
      </button>
      {/* Mobile: icon trigger */}
      <Button
        variant="ghost"
        size="icon"
        className="sm:hidden"
        aria-label="Search"
        onClick={() => changeOpen(true)}
      >
        <Search className="size-4.5" aria-hidden />
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={changeOpen}
        title="Search tvinfo"
        description="Search series, movies, and people"
        className="top-[22%] sm:max-w-2xl"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search series, movies, people…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList className="max-h-[30rem]">
          {query.trim().length >= 2 ? <CommandEmpty>
            {loading
              ? "Searching the encyclopedia…"
              : "No results found."}
          </CommandEmpty> : null}

          {query.trim().length < 2 && suggestions.length ? (
            <CommandGroup heading="Suggestions for you" className="[&_[cmdk-group-items]]:grid [&_[cmdk-group-items]]:grid-cols-1 [&_[cmdk-group-items]]:gap-2 sm:[&_[cmdk-group-items]]:grid-cols-2">
              {suggestions.map((item) => {
                const Icon = item.entityType === "series" ? Tv : item.entityType === "movie" ? Film : User;
                return <CommandItem key={`suggestion-${item.entityType}-${item.id}`} value={`suggestion-${item.entityType}-${item.slug}`} onSelect={() => go(suggestionUrl(item))} className="min-h-24 items-center gap-3 rounded-lg p-2.5">
                  <div className={`relative shrink-0 overflow-hidden bg-muted ring-1 ring-border/60 ${item.entityType === "person" ? "size-16 rounded-full" : "h-20 w-14 rounded-md"}`}>
                    {item.imageUrl ? <Image src={item.imageUrl} alt="" aria-hidden fill sizes="64px" className={`object-cover ${item.entityType === "person" ? "object-top" : ""}`} /> : <Icon className="absolute inset-0 m-auto size-5 text-muted-foreground" />}
                  </div>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{item.title}</span><span className="block truncate text-xs capitalize text-muted-foreground">{[item.entityType, item.subtitle].filter(Boolean).join(" · ")}</span></span>
                </CommandItem>;
              })}
              <p className="col-span-full px-2 pb-2 pt-1 text-xs text-muted-foreground">Type at least 2 characters for specific results.</p>
            </CommandGroup>
          ) : null}

          {shown.series.length > 0 ? (
            <CommandGroup heading={`Series · ${shown.series.length}`}>
              {shown.series.map((s) => (
                <CommandItem
                  key={s.id}
                  value={`series-${s.slug}`}
                  onSelect={() => go(seriesUrl(s))}
                  className="min-h-24 py-2.5"
                >
                  <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-border/60">
                    {s.posterUrl ? (
                      <Image
                        src={s.posterUrl}
                        alt=""
                        aria-hidden
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : (
                      <Tv className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-hidden />
                    )}
                  </div>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate font-medium">{s.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      {s.firstAirDate ? <span>{s.firstAirDate.slice(0, 4)}</span> : null}
                      {s.network ? <span>{s.network}</span> : null}
                      <span className="capitalize">{s.status}</span>
                    </span>
                  </span>
                  {s.rating ? (
                    <span className="mr-6 flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                      <Star className="size-3 fill-current" aria-hidden />
                      {s.rating.toFixed(1)}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {shown.people.length > 0 ? (
            <CommandGroup heading={`People · ${shown.people.length}`}>
              {shown.people.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`person-${p.slug}`}
                  onSelect={() => go(personUrl(p))}
                  className="min-h-18 py-2.5"
                >
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-border/60">
                    {p.photoUrl ? (
                      <Image
                        src={p.photoUrl}
                        alt=""
                        aria-hidden
                        fill
                        sizes="56px"
                        className="object-cover object-top"
                      />
                    ) : (
                      <User className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-hidden />
                    )}
                  </div>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[p.country, p.gender].filter(Boolean).join(" · ") || "Person"}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {shown.movies.length > 0 ? (
            <CommandGroup heading={`Movies · ${shown.movies.length}`}>
              {shown.movies.map((movie) => (
                <CommandItem key={movie.id} value={`movie-${movie.slug}`} onSelect={() => go(movieUrl(movie))} className="min-h-20 py-2.5">
                  <div className="relative h-16 w-11 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-border/60">
                    {movie.posterUrl ? <Image src={movie.posterUrl} alt="" aria-hidden fill sizes="44px" className="object-cover" /> : <Film className="absolute inset-0 m-auto size-5 text-muted-foreground" />}
                  </div>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{movie.title}</span><span className="text-xs text-muted-foreground">{[movie.releaseDate?.slice(0,4), movie.studio].filter(Boolean).join(" · ")}</span></span>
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
                  {loading ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Search className="size-4" aria-hidden />
                  )}
                  <span className="flex-1">See all results for “{query.trim()}”</span>
                  <span className="mr-6 text-xs text-muted-foreground">Enter ↵</span>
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
