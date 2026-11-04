"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Film, LoaderCircle, Search, Tv, User } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { SearchResults } from "@/lib/data/types";
import { movieUrl, personUrl, seriesUrl } from "@/lib/entity-url";

const EMPTY: SearchResults = { series: [], people: [], movies: [] };

export function SearchForm() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const committedQuery = searchParams.get("q") ?? "";
  const [value, setValue] = useState(committedQuery);
  const [focused, setFocused] = useState(false);
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const commit = (q: string) => {
    const trimmed = q.trim();
    router.replace(
      trimmed ? `${pathname}?q=${encodeURIComponent(trimmed)}` : pathname,
      { scroll: false },
    );
  };

  useEffect(() => () => clearTimeout(debounce.current), []);

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) return;
    // The committed query was already resolved by the SearchResults Server
    // Component. Only fetch previews for uncommitted text the user is typing.
    if (query === committedQuery.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&external=1`,
          { signal: controller.signal },
        );
        if (response.ok) setResults(await response.json());
      } catch {
        // Ignore aborted and temporary offline requests.
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [committedQuery, value]);

  const shown = value.trim().length >= 2 ? results : EMPTY;
  const showPreview = focused && value.trim().length >= 2;
  const hasResults = shown.series.length > 0 || shown.people.length > 0 || shown.movies.length > 0;

  const go = (href: string) => {
    setFocused(false);
    router.push(href);
  };

  return (
    <form
      role="search"
      className="relative max-w-xl"
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(debounce.current);
        commit(value);
      }}
    >
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        name="q"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          clearTimeout(debounce.current);
          debounce.current = setTimeout(() => commit(e.target.value), 700);
        }}
        placeholder="Search series, movies and people…"
        aria-label="Search series, movies and people"
        aria-expanded={showPreview}
        aria-controls="search-live-previews"
        autoFocus
        className="h-11 pl-9"
      />

      {showPreview ? (
        <div
          id="search-live-previews"
          className="absolute top-full z-40 mt-2 max-h-[30rem] w-full overflow-y-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl"
        >
          {loading && !hasResults ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              Searching…
            </div>
          ) : null}

          {!loading && !hasResults ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No matching series or people.
            </p>
          ) : null}

          {shown.series.length ? (
            <section aria-labelledby="series-preview-heading">
              <h2
                id="series-preview-heading"
                className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
              >
                Series · {shown.series.length}
              </h2>
              <div className="space-y-1">
                {shown.series.slice(0, 3).map((series) => (
                  <button
                    key={series.id}
                    type="button"
                    onClick={() => go(seriesUrl(series))}
                    className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <span className="relative h-16 w-11 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-border/60">
                      {series.posterUrl ? (
                        <Image
                          src={series.posterUrl}
                          alt=""
                          aria-hidden
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      ) : (
                        <Tv className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{series.title}</span>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">
                        {[series.firstAirDate?.slice(0, 4), series.network, series.status]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    {series.rating ? (
                      <span className="shrink-0 text-xs font-medium text-primary">
                        ★ {series.rating.toFixed(1)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {shown.people.length ? (
            <section
              aria-labelledby="people-preview-heading"
              className={shown.series.length ? "mt-2 border-t pt-2" : undefined}
            >
              <h2
                id="people-preview-heading"
                className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
              >
                People · {shown.people.length}
              </h2>
              <div className="grid gap-1 sm:grid-cols-2">
                {shown.people.slice(0, 6).map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => go(personUrl(person))}
                    className="flex min-w-0 items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-border/60">
                      {person.photoUrl ? (
                        <Image
                          src={person.photoUrl}
                          alt=""
                          aria-hidden
                          fill
                          sizes="56px"
                          className="object-cover object-top"
                        />
                      ) : (
                        <User className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{person.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {[person.country, person.gender].filter(Boolean).join(" · ") || "Person"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {shown.movies.length ? (
            <section className="mt-2 border-t pt-2" aria-labelledby="movies-preview-heading">
              <h2 id="movies-preview-heading" className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Movies · {shown.movies.length}</h2>
              <div className="space-y-1">{shown.movies.slice(0,3).map((movie) => <button key={movie.id} type="button" onClick={() => go(movieUrl(movie))} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"><span className="relative h-16 w-11 shrink-0 overflow-hidden rounded-md bg-muted">{movie.posterUrl ? <Image src={movie.posterUrl} alt="" fill sizes="44px" className="object-cover" /> : <Film className="absolute inset-0 m-auto size-5 text-muted-foreground" />}</span><span className="min-w-0"><span className="block truncate font-medium">{movie.title}</span><span className="text-xs text-muted-foreground">{movie.releaseDate?.slice(0,4) ?? "TBA"}</span></span></button>)}</div>
            </section>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
