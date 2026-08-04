"use client";

/**
 * Watchlist state, currently persisted to localStorage.
 *
 * In the backend phase only the internals of this file change (localStorage →
 * API calls against the user's account); every component using the hook keeps
 * the same contract. Entries snapshot basic series info at add-time so the
 * watchlist page needs no extra data fetching.
 */
import { useSyncExternalStore } from "react";

export type WatchStatus = "watching" | "planned" | "completed";

export interface WatchlistEntry {
  seriesId: string;
  slug: string;
  title: string;
  posterUrl?: string;
  status: WatchStatus;
  addedAt: number;
}

export const WATCH_STATUS_LABELS: Record<WatchStatus, string> = {
  watching: "Watching",
  planned: "Plan to watch",
  completed: "Completed",
};

const STORAGE_KEY = "tvinfo.watchlist.v1";
const EMPTY: WatchlistEntry[] = [];

let cache: WatchlistEntry[] | null = null;
const listeners = new Set<() => void>();

function read(): WatchlistEntry[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    cache = raw ? (JSON.parse(raw) as WatchlistEntry[]) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(entries: WatchlistEntry[]) {
  cache = entries;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // storage full or unavailable — state still works for this session
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useWatchlist() {
  const entries = useSyncExternalStore(
    subscribe,
    read,
    // Server / prerender snapshot: empty, so cached pages are identical for
    // every visitor and personal state hydrates in on the client.
    () => EMPTY,
  );

  const get = (seriesId: string) =>
    entries.find((e) => e.seriesId === seriesId);

  const add = (
    series: Omit<WatchlistEntry, "status" | "addedAt">,
    status: WatchStatus = "planned",
  ) => {
    const rest = read().filter((e) => e.seriesId !== series.seriesId);
    write([...rest, { ...series, status, addedAt: Date.now() }]);
  };

  const setStatus = (seriesId: string, status: WatchStatus) => {
    write(
      read().map((e) => (e.seriesId === seriesId ? { ...e, status } : e)),
    );
  };

  const remove = (seriesId: string) => {
    write(read().filter((e) => e.seriesId !== seriesId));
  };

  return { entries, get, add, setStatus, remove };
}
