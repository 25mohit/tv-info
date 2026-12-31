"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Film, LoaderCircle, Search, Tv, UserRound } from "lucide-react";

import { MovieCard } from "@/components/movie/movie-card";
import { PersonCard } from "@/components/person/person-card";
import { SeriesCard } from "@/components/series/series-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  Movie,
  Person,
  PersonListItem,
  Series,
} from "@/lib/data/types";
import { movieUrl, personUrl, seriesUrl } from "@/lib/entity-url";
import { fetchPublicBackend } from "@/lib/public-backend-client";
import { EMPTY_SEARCH_RESULTS, SearchLifecycle, type SearchLifecycleState } from "@/lib/search-lifecycle";

export type CatalogKind = "series" | "movie" | "person";
type CatalogItem = Series | Movie | PersonListItem;

const BATCH_SIZE = 12;
const FIRST_ADDITIONAL_PAGE = 4;

const labels: Record<
  CatalogKind,
  { singular: string; plural: string; placeholder: string }
> = {
  series: {
    singular: "series",
    plural: "series",
    placeholder: "Search for an exact series…",
  },
  movie: {
    singular: "movie",
    plural: "movies",
    placeholder: "Search for an exact movie…",
  },
  person: {
    singular: "person",
    plural: "people",
    placeholder: "Search for an exact person…",
  },
};

function itemId(kind: CatalogKind, item: CatalogItem) {
  return kind === "person"
    ? (item as PersonListItem).person.id
    : (item as Series | Movie).id;
}

function personSubtitle(item: PersonListItem) {
  const role =
    item.creditKinds.length > 1
      ? "Cast & crew"
      : item.creditKinds[0] === "crew"
        ? "Crew"
        : "Cast";
  const titles = [
    item.seriesCount ? `${item.seriesCount} series` : "",
    item.movieCount ? `${item.movieCount} movies` : "",
  ].filter(Boolean).join(" · ") || "No linked titles yet";
  return `${titles} · ${role}`;
}

function CatalogSearchPrompt({ kind, focusOnMount }: { kind: CatalogKind; focusOnMount?: boolean; }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [searchState, setSearchState] = useState<
    SearchLifecycleState & { query: string; kind: CatalogKind }
  >({ loading: false, results: EMPTY_SEARCH_RESULTS, query: "", kind });
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (focusOnMount && document.activeElement === document.body) {
      sectionRef.current?.focus();
    }
  }, [focusOnMount]);

  useEffect(() => {
    const lifecycle = new SearchLifecycle({
      debounceMs: 180,
      requestPath: (value) => kind === "person"
        ? `/api/search/people?q=${encodeURIComponent(value)}&external=1`
        : `/api/search?q=${encodeURIComponent(value)}&external=1`,
      onStateChange: (state) => setSearchState({ ...state, query, kind }),
    });
    lifecycle.start(query.trim());
    return () => lifecycle.stop();
  }, [kind, query]);

  // Never render matches belonging to a previous query or catalog kind,
  // even before the effect has started the next debounced lookup.
  const current = searchState.query === query && searchState.kind === kind
    ? searchState
    : { loading: query.trim().length >= 2, results: EMPTY_SEARCH_RESULTS, error: undefined };
  const { loading, error, results } = current;
  const matches = kind === "series" ? results.series : kind === "movie" ? results.movies : results.people;

  const goToItem = (item: Series | Movie | Person) => {
    setFocused(false);
    if (kind === "series") router.push(seriesUrl(item as Series));
    else if (kind === "movie") router.push(movieUrl(item as Movie));
    else router.push(personUrl(item as Person));
  };

  const showPreviews = focused && query.trim().length >= 2;
  const Icon = kind === "series" ? Tv : kind === "movie" ? Film : UserRound;

  return (
    <section
      className="rounded-xl bg-muted/35 px-4 py-8 sm:px-8"
      aria-label={`Search ${labels[kind].plural}`}
      ref={sectionRef}
      tabIndex={-1}
    >
      <div className="mx-auto max-w-2xl text-center">
        <Icon className="mx-auto size-6 text-primary" aria-hidden />
        <h2 className="mt-3 font-heading text-xl font-semibold">
          Looking for a specific {labels[kind].singular}?
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Search the complete {labels[kind].plural} catalog by name.
        </p>

        <form
          className="relative mx-auto mt-5 max-w-xl text-left"
          role="search"
          onFocusCapture={() => setFocused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const value = query.trim();
            if (value) router.push(`/search?q=${encodeURIComponent(value)}`);
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              setSearchState({
                loading: value.trim().length >= 2,
                results: EMPTY_SEARCH_RESULTS,
                query: value,
                kind,
              });
            }}
            placeholder={labels[kind].placeholder}
            aria-label={labels[kind].placeholder}
            aria-expanded={showPreviews}
            className="h-11 bg-background pl-9"
          />

          {showPreviews ? (
            <div className="absolute top-full z-40 mt-2 w-full overflow-hidden rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl">
              {loading && matches.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  Searching…
                </div>
              ) : null}
              {error ? (
                <p role="status" className="py-8 text-center text-sm text-muted-foreground">
                  Search is temporarily unavailable. Edit your search to try again.
                </p>
              ) : null}
              {!loading && !error && matches.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No matching {labels[kind].plural} found.
                </p>
              ) : null}
              {matches.length ? (
                <div className="grid gap-1 sm:grid-cols-2">
                  {matches.slice(0, 6).map((item) => {
                    const title = kind === "person" ? (item as Person).name : (item as Series | Movie).title;
                    const image = kind === "person" ? (item as Person).photoUrl : (item as Series | Movie).posterUrl;
                    const subtitle = kind === "series"
                      ? [(item as Series).firstAirDate?.slice(0, 4), (item as Series).network].filter(Boolean).join(" · ")
                      : kind === "movie"
                        ? (item as Movie).releaseDate?.slice(0, 4) ?? "Release date unavailable"
                        : (item as Person).country ?? "Person";
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => goToItem(item)}
                        className="flex min-w-0 items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                      >
                        <span className={`relative shrink-0 overflow-hidden bg-muted ${kind === "person" ? "size-14 rounded-full" : "h-16 w-11 rounded-md"}`}>
                          {image ? (
                            <Image src={image} alt="" aria-hidden fill sizes="56px" className="object-cover object-top" />
                          ) : (
                            <Icon className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-hidden />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{title}</span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{subtitle}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </form>
      </div>
    </section>
  );
}

export function ProgressiveCatalogGrid({
  kind,
  initialItems,
  initialHasMore,
  params,
}: {
  kind: CatalogKind;
  initialItems: CatalogItem[];
  initialHasMore: boolean;
  params: Record<string, string | undefined>;
}) {
  const [items, setItems] = useState(initialItems);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loads, setLoads] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMoreButton = useRef<HTMLButtonElement>(null);
  const [focusSearch, setFocusSearch] = useState(false);

  const request = useRef({
    pending: false,
    nextPage: FIRST_ADDITIONAL_PAGE,
    hasMore: initialHasMore,
  });

  const loadMore = useCallback(async (source: "manual" | "auto") => {
    const current = request.current;
    if (current.pending || !current.hasMore) return;
    current.pending = true;
    setLoading(true);
    setError(false);
    try {
      const search = new URLSearchParams({
        type: kind,
        page: String(current.nextPage),
        pageSize: String(BATCH_SIZE),
      });
      for (const [key, value] of Object.entries(params)) {
        if (value) search.set(key, value);
      }
      const response = await fetchPublicBackend(`/api/catalog?${search.toString()}`);
      if (!response.ok) throw new Error("Unable to load more catalog items.");
      const batch = (await response.json()) as {
        items: CatalogItem[];
        hasMore: boolean;
      };
      setItems((current) => {
        const known = new Set(current.map((item) => itemId(kind, item)));
        return [
          ...current,
          ...batch.items.filter((item) => !known.has(itemId(kind, item))),
        ];
      });
      if (!batch.hasMore) {
        setFocusSearch(
          source === "manual" &&
            loadMoreButton.current !== null &&
            document.activeElement === loadMoreButton.current,
        );
      }
      current.hasMore = batch.hasMore;
      current.nextPage += 1;
      setHasMore(batch.hasMore);
      setLoads((current) => current + 1);
    } catch {
      setError(true);
    } finally {
      current.pending = false
      setLoading(false);
    }
  }, [kind, params]);

  useEffect(() => {
    const target = sentinel.current;
    if (!target || error || !hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore("auto");
      },
      { rootMargin: "500px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [error, hasMore, loadMore, loads]);

  const showSearch = !hasMore;

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {items.map((item) => {
          const id = itemId(kind, item);
          if (kind === "series")
            return <SeriesCard key={id} series={item as Series} />;
          if (kind === "movie")
            return <MovieCard key={id} movie={item as Movie} />;
          const person = item as PersonListItem;
          return (
            <PersonCard
              key={id}
              person={person.person}
              subtitle={personSubtitle(person)}
            />
          );
        })}
      </div>

      {!showSearch ? (
        <div
          ref={sentinel}
          className="flex min-h-16 items-center justify-center"
          aria-live="polite"
        >
          <Button
            type="button"
            variant="outline"
            aria-disabled={loading}
            className="aria-disabled:opacity-50"
            onClick={() => void loadMore("manual")}
            ref={loadMoreButton}
          >
            {loading ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                Loading more {labels[kind].plural}…
              </>
            ) : error ? (
              "Try loading again"
            ) : (
              "Load more"
            )}
          </Button>
        </div>
      ) : (
        <CatalogSearchPrompt kind={kind} focusOnMount={focusSearch} />
      )}
    </div>
  );
}
