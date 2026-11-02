import "server-only";

import { backendFetch } from "@/lib/backend";
import type { SearchResults } from "@/lib/data/types";

export async function importTmdbSearch(query: string): Promise<SearchResults> {
  const response = await backendFetch(`/api/search?q=${encodeURIComponent(query)}&external=1`);
  if (!response.ok) throw new Error(`Backend search failed (${response.status})`);
  return await response.json() as SearchResults;
}
