"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Film, LoaderCircle, Search, Tv, User } from "lucide-react";

import { Input } from "@/components/ui/input";
import { movieUrl, personUrl, seriesUrl } from "@/lib/entity-url";
import { EMPTY_SEARCH_RESULTS, SearchLifecycle, uncommittedSearchQuery, type SearchLifecycleState } from "@/lib/search-lifecycle";

export function SearchForm() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const committedQuery = searchParams.get("q") ?? "";
  const [value, setValue] = useState(committedQuery);
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<SearchLifecycleState>({
    loading: false,
    results: EMPTY_SEARCH_RESULTS,
  });
  const [committing, setCommitting] = useState<string | null>(null);
  const search = useMemo(() => new SearchLifecycle({ onStateChange: setPreview }), []);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const commit = (q: string) => {
    const trimmed = q.trim();
    search.cancel();
    setCommitting(trimmed);
    router.replace(
      trimmed ? `${pathname}?q=${encodeURIComponent(trimmed)}` : pathname,
      { scroll: false },
    );
  };

  useEffect(() => () => clearTimeout(debounce.current), []);

  // The server renders committed searches; the preview only belongs to uncommitted input.
  const previewQuery = uncommittedSearchQuery(value, committedQuery, committing);
  useEffect(() => {
    search.start(previewQuery);
    return () => search.stop();
  }, [previewQuery, search]);

  const shown = previewQuery ? preview.results : EMPTY_SEARCH_RESULTS;
  const showPreview = focused && Boolean(previewQuery);
  const { loading, error } = preview;
  const hasResults = shown.series.length > 0 || shown.people.length > 0 || shown.movies.length > 0;

  const go = (href: string) => {
    // A slow route transition can leave the form mounted past the auto-submit deadline.
    clearTimeout(debounce.current);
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
          const next = e.target.value;
          if (uncommittedSearchQuery(next, committedQuery, null) !== previewQuery) search.cancel();
          setCommitting(null);
          setValue(next);
          clearTimeout(debounce.current);
          debounce.current = setTimeout(() => commit(next), 700);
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
            <p className="py-8 text-center text-sm text-muted-foreground" role="status">
              {error ? "Could not load previews. Try again or submit your search." : "No matching series, movies or people."}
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
