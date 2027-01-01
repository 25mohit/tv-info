"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PeopleFilterOptions } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { personUrl } from "@/lib/entity-url";
import { createPeoplePreviewLifecycle, toPeoplePreview, type PeoplePreviewState } from "@/lib/people-preview";
import { EMPTY_SEARCH_RESULTS } from "@/lib/search-lifecycle";

const ALL = "all";

const SORT_OPTIONS = [
  { value: "connected", label: "Most connected" },
  { value: "name", label: "Name A–Z" },
  { value: "birth-newest", label: "Youngest first" },
  { value: "birth-oldest", label: "Oldest first" },
];

export function PeopleFilterBar({
  options,
}: {
  options: PeopleFilterOptions;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [previewQuery, setPreviewQuery] = useState(searchParams.get("q") ?? "");
  const [preview, setPreview] = useState<PeoplePreviewState>({
    loading: false,
    results: EMPTY_SEARCH_RESULTS,
    people: [],
  });
  const [searchFocused, setSearchFocused] = useState(false);
  const lifecycle = useMemo(
    () => createPeoplePreviewLifecycle((state) => setPreview(toPeoplePreview(state))),
    [],
  );
  const previewPeople = preview.people;
  const previewLoading = preview.loading;
  const previewError = preview.error;

  const navigate = (next: URLSearchParams) => {
    next.delete("page");
    const query = next.toString();
    startTransition(() => router.push(query ? `${pathname}?${query}` : pathname));
  };

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== ALL) next.set(key, value);
    else next.delete(key);
    navigate(next);
  };

  const advancedKeys = [
    "role",
    "gender",
    "country",
    "series",
    "minSeries",
    "photo",
  ];
  const activeCount = advancedKeys.filter((key) => searchParams.has(key)).length;
  const hasAnyFilters =
    activeCount > 0 || searchParams.has("q") || searchParams.has("sort");
  const [expanded, setExpanded] = useState(activeCount > 0);
  const showPreviews = searchFocused && previewQuery.trim().length >= 2;

  useEffect(() => {
    const query = previewQuery.trim();
    // Only the latest typed name drives the preview; a shorter or blurred
    // input clears stale matches immediately and stops the in-flight request.
    if (query.length < 2 || !searchFocused) {
      lifecycle.cancel();
      return;
    }
    lifecycle.start(query);
    return () => lifecycle.stop();
  }, [previewQuery, searchFocused, lifecycle]);

  return (
    <section
      aria-label="People filters"
      className={cn(
        "transition-opacity",
        pending && "opacity-60",
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          className="relative flex min-w-0 flex-1 gap-2 sm:max-w-xl"
          onFocusCapture={() => setSearchFocused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setSearchFocused(false);
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            setSearchFocused(false);
            const data = new FormData(event.currentTarget);
            setParam("q", String(data.get("q") ?? "").trim());
          }}
        >
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              key={searchParams.get("q") ?? ""}
              name="q"
              defaultValue={searchParams.get("q") ?? ""}
              onChange={(event) => setPreviewQuery(event.target.value)}
              placeholder="Search people by name…"
              aria-label="Search people by name"
              aria-expanded={showPreviews}
              aria-controls="people-search-previews"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>

          {showPreviews ? (
            <div
              id="people-search-previews"
              className="absolute top-full left-0 z-50 mt-2 w-full overflow-hidden rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl"
            >
              {previewLoading && previewPeople.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Searching people…
                </div>
              ) : null}

              {!previewLoading && previewPeople.length === 0 ? (
                <p
                  className="py-8 text-center text-sm text-muted-foreground"
                  role="status"
                >
                  {previewError
                    ? "Could not load people previews. Edit the name to try again."
                    : `No people match “${previewQuery.trim()}”.`}
                </p>
              ) : null}

              {previewPeople.length > 0 ? (
                <>
                  <div className="flex items-center justify-between px-2 py-1.5 text-xs text-muted-foreground">
                    <span>People</span>
                    <span>{previewPeople.length} results</span>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {previewPeople.slice(0, 6).map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          router.push(personUrl(person));
                        }}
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
                            <span className="absolute inset-0 flex items-center justify-center text-lg font-medium text-muted-foreground">
                              {person.name.charAt(0)}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {person.name}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {[person.country, person.gender]
                              .filter(Boolean)
                              .join(" · ") || "Person"}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="mt-2 flex w-full items-center justify-center gap-2 border-t px-3 pt-3 pb-1 text-sm font-medium text-primary hover:underline"
                  >
                    <Search className="size-4" aria-hidden />
                    View all matching people
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </form>

        <div className="flex shrink-0 items-center justify-end gap-2">
          {hasAnyFilters ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                setPreviewQuery("");
                lifecycle.cancel();
                setPreview({ loading: false, results: EMPTY_SEARCH_RESULTS, people: [] });
                startTransition(() => router.push(pathname));
              }}
            >
              <X className="size-4" aria-hidden />
              Clear all
            </Button>
          ) : null}
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="advanced-people-filters"
            onClick={() => setExpanded((current) => !current)}
            className="group flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm font-medium text-primary shadow-xs transition-[color,background-color,border-color] hover:border-primary/40 hover:bg-accent"
          >
            <SlidersHorizontal className="size-4 shrink-0" aria-hidden />
            <span>Advanced filters</span>
            {activeCount > 0 ? (
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {activeCount}
              </span>
            ) : null}
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out motion-reduce:transition-none",
                expanded && "rotate-180",
              )}
              aria-hidden
            />
          </button>
        </div>
      </div>

      <div
        id="advanced-people-filters"
        className={cn(
          "grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          expanded
            ? "mt-4 grid-rows-[1fr] opacity-100"
            : "pointer-events-none mt-0 grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="grid grid-cols-2 gap-2 border-t pt-4 sm:grid-cols-3 lg:grid-cols-7">
        <Select
          value={searchParams.get("role") ?? ALL}
          onValueChange={(value) => setParam("role", value)}
        >
          <SelectTrigger className="w-full" aria-label="Filter by credit role">
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any role</SelectItem>
            <SelectItem value="cast">Cast</SelectItem>
            <SelectItem value="crew">Crew</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={searchParams.get("gender") ?? ALL}
          onValueChange={(value) => setParam("gender", value)}
        >
          <SelectTrigger className="w-full" aria-label="Filter by gender">
            <SelectValue placeholder="Gender" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any gender</SelectItem>
            {options.genders.map((gender) => (
              <SelectItem key={gender} value={gender}>
                {gender}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <SearchableSelect
          value={searchParams.get("country") ?? ALL}
          onValueChange={(value) => setParam("country", value)}
          options={[
            { value: ALL, label: "Any country" },
            ...options.countries.map((country) => ({ value: country, label: country })),
          ]}
          ariaLabel="Filter by country"
          placeholder="Any country"
          searchPlaceholder="Search countries…"
          emptyMessage="No matching country."
          className="w-full"
        />

        <SearchableSelect
          value={searchParams.get("series") ?? ALL}
          onValueChange={(value) => setParam("series", value)}
          options={[
            { value: ALL, label: "Any series" },
            ...options.series.map((series) => ({ value: series.id, label: series.title })),
          ]}
          ariaLabel="Filter by credited series"
          placeholder="Any series"
          searchPlaceholder="Search series…"
          emptyMessage="No matching series."
          className="w-full"
        />

        <Select
          value={searchParams.get("minSeries") ?? ALL}
          onValueChange={(value) => setParam("minSeries", value)}
        >
          <SelectTrigger className="w-full" aria-label="Minimum series credits">
            <SelectValue placeholder="Connections" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any connections</SelectItem>
            <SelectItem value="2">2+ series</SelectItem>
            <SelectItem value="3">3+ series</SelectItem>
            <SelectItem value="5">5+ series</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={searchParams.get("photo") ?? ALL}
          onValueChange={(value) => setParam("photo", value)}
        >
          <SelectTrigger className="w-full" aria-label="Filter by photo availability">
            <SelectValue placeholder="Photo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Photo optional</SelectItem>
            <SelectItem value="yes">Has photo</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={searchParams.get("sort") ?? "connected"}
          onValueChange={(value) => setParam("sort", value)}
        >
          <SelectTrigger className="col-span-2 w-full sm:col-span-1" aria-label="Sort people">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
          </div>
        </div>
      </div>
    </section>
  );
}
