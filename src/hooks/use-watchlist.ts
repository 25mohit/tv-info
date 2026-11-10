"use client";

/**
 * An optimistic local store that syncs to the signed-in user's account. Guests
 * keep the same fully functional localStorage experience; their entries are
 * merged into MongoDB automatically after sign-in.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useAuthState } from "@/components/auth/auth-state-provider";
import {
  WatchlistStore,
  type WatchlistEntry,
  type WatchStatus,
} from "@/lib/watchlist-store";

export type { WatchlistEntry, WatchStatus } from "@/lib/watchlist-store";

export const WATCH_STATUS_LABELS: Record<WatchStatus, string> = {
  watching: "Watching",
  planned: "Plan to watch",
  completed: "Completed",
};

let browserStore: WatchlistStore | null = null;
const serverStore = new WatchlistStore(
  { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  async () => new Response(null, { status: 503 }),
);

function getBrowserStore() {
  if (!browserStore) {
    browserStore = new WatchlistStore(window.localStorage, window.fetch.bind(window));
    window.addEventListener("storage", (event) => browserStore?.handleStorageChange(event.key));
  }
  return browserStore;
}

export function useWatchlist() {
  const { data: session, isPending: sessionPending } = useAuthState();
  const userId = session?.user.id;
  const store = useMemo(
    () => typeof window === "undefined" ? serverStore : getBrowserStore(),
    [],
  );

  useEffect(() => {
    if (sessionPending) return;
    void store.setActiveUser(userId ?? null);
  }, [sessionPending, store, userId]);

  const entries = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    // Server / prerender snapshot: empty, so cached pages are identical for
    // every visitor and personal state hydrates in on the client.
    store.getServerSnapshot,
  );

  const get = (entityId: string, entityType: "series" | "movie" = "series") =>
    entries.find((entry) => (entry.entityType ?? "series") === entityType && (entry.entityId ?? entry.seriesId) === entityId);

  const add = (
    series: Omit<WatchlistEntry, "status" | "addedAt">,
    status: WatchStatus = "planned",
  ) => {
    store.add(series, status);
  };

  const setStatus = (entityId: string, status: WatchStatus, entityType: "series" | "movie" = "series") => {
    store.setStatus(entityId, status, entityType);
  };

  const remove = (entityId: string, entityType: "series" | "movie" = "series") => {
    store.remove(entityId, entityType);
  };

  return { entries, get, add, setStatus, remove };
}
