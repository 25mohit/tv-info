import type { Person, SearchResults } from "./data/types";
import { SearchLifecycle, type SearchLifecycleState } from "./search-lifecycle";

export const PEOPLE_PREVIEW_DEBOUNCE_MS = 150;

/** The people preview endpoint used by the inline People filter search. */
export function peoplePreviewPath(query: string) {
  return `/api/search/people?q=${encodeURIComponent(query)}&external=1`;
}

/**
 * Builds the lifecycle that keeps the inline People filter preview tied to the
 * latest typed name: stale matches are cleared immediately, late responses from
 * cancelled or superseded lookups are ignored, and a failed lookup is reported
 * separately from a successful empty result.
 */
export function createPeoplePreviewLifecycle(
  onStateChange: (state: SearchLifecycleState) => void,
  options: { debounceMs?: number; fetcher?: typeof fetch } = {},
) {
  return new SearchLifecycle({
    debounceMs: options.debounceMs ?? PEOPLE_PREVIEW_DEBOUNCE_MS,
    fetcher: options.fetcher,
    requestPath: peoplePreviewPath,
    onStateChange,
  });
}

export type PeoplePreviewState = SearchLifecycleState & { people: Person[] };

/** Projects the lifecycle state onto the people preview list the bar renders. */
export function toPeoplePreview(state: SearchLifecycleState): PeoplePreviewState {
  return { ...state, people: (state.results as SearchResults).people };
}
