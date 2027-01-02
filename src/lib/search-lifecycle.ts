import type { SearchResults } from "@/lib/data/types";

export const EMPTY_SEARCH_RESULTS: SearchResults = { series: [], people: [], movies: [] };

/** A preview is only for input that has not been committed or queued for navigation. */
export function uncommittedSearchQuery(value: string, committed: string, committing: string | null) {
  const query = value.trim();
  return query.length >= 2 && query !== committed.trim() && query !== committing ? query : "";
}

export type SearchLifecycleState = {
  loading: boolean;
  results: SearchResults;
  error?: true;
};

type SearchLifecycleOptions = {
  fetcher?: typeof fetch;
  debounceMs?: number;
  requestPath?: (query: string) => string;
  onStateChange: (state: SearchLifecycleState) => void;
};

/** Keeps search UI state tied to the most recent query, even if abort is ignored. */
export class SearchLifecycle {
  private readonly debounceMs: number;
  private controller: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: SearchLifecycleOptions) {
    this.debounceMs = options.debounceMs ?? 450;
  }

  start(query: string) {
    this.stop();
    if (query.length < 2) {
      this.options.onStateChange({ loading: false, results: EMPTY_SEARCH_RESULTS });
      return;
    }

    const controller = new AbortController();
    this.controller = controller;
    this.options.onStateChange({ loading: true, results: EMPTY_SEARCH_RESULTS });
    this.timer = setTimeout(async () => {
      try {
        const fetcher = this.options.fetcher ?? fetch;
        const path = this.options.requestPath?.(query) ?? `/api/search?q=${encodeURIComponent(query)}&external=1`;
        const response = await fetcher(path, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Search request failed");
        const results = await response.json() as SearchResults;
        if (!controller.signal.aborted) {
          this.options.onStateChange({ loading: false, results });
        }
      } catch {
        if (!controller.signal.aborted) {
          this.options.onStateChange({ loading: false, results: EMPTY_SEARCH_RESULTS, error: true });
        }
      }
    }, this.debounceMs);
  }

  cancel() {
    this.stop();
    this.options.onStateChange({ loading: false, results: EMPTY_SEARCH_RESULTS });
  }

  /** Silently disposes work during an effect cleanup or before a new query. */
  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.controller?.abort();
    this.controller = null;
  }
}
