import type { SearchResults } from "@/lib/data/types";

export const EMPTY_SEARCH_RESULTS: SearchResults = { series: [], people: [], movies: [] };

export type SearchLifecycleState = {
  loading: boolean;
  results: SearchResults;
};

type SearchLifecycleOptions = {
  fetcher?: typeof fetch;
  debounceMs?: number;
  onStateChange: (state: SearchLifecycleState) => void;
};

/** Keeps search UI state tied to the most recent query, even if abort is ignored. */
export class SearchLifecycle {
  private readonly fetcher: typeof fetch;
  private readonly debounceMs: number;
  private controller: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: SearchLifecycleOptions) {
    this.fetcher = options.fetcher ?? fetch;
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
        const response = await this.fetcher(`/api/search?q=${encodeURIComponent(query)}&external=1`, {
          signal: controller.signal,
        });
        const results = response.ok ? await response.json() as SearchResults : EMPTY_SEARCH_RESULTS;
        if (!controller.signal.aborted) {
          this.options.onStateChange({ loading: false, results });
        }
      } catch {
        if (!controller.signal.aborted) {
          this.options.onStateChange({ loading: false, results: EMPTY_SEARCH_RESULTS });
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
