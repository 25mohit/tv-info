"use client";

/**
 * An optimistic local store that syncs to the signed-in user's account. Guests
 * keep the same fully functional localStorage experience; their entries are
 * merged into MongoDB automatically after sign-in.
 */
import { useEffect, useSyncExternalStore } from "react";

export type WatchStatus = "watching" | "planned" | "completed";

export interface WatchlistEntry {
  seriesId: string;
  slug: string;
  publicId?: string;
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
let syncStarted = false;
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

async function request(path: string, init?: RequestInit) {
  try {
    return await fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
    });
  } catch {
    return null;
  }
}

async function syncWithAccount() {
  const local = read();
  const response = await request("/api/watchlist");
  if (!response?.ok) return;

  const payload = (await response.json()) as { entries: WatchlistEntry[] };
  if (local.length) {
    await request("/api/watchlist", {
      method: "POST",
      body: JSON.stringify({ entries: local }),
    });
  }

  const merged = new Map(
    [...payload.entries, ...local].map((entry) => [entry.seriesId, entry]),
  );
  write([...merged.values()]);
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
  useEffect(() => {
    if (syncStarted) return;
    syncStarted = true;
    void syncWithAccount();
  }, []);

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
    const entry = { ...series, status, addedAt: Date.now() };
    write([...rest, entry]);
    void request("/api/watchlist", {
      method: "POST",
      body: JSON.stringify(entry),
    });
  };

  const setStatus = (seriesId: string, status: WatchStatus) => {
    write(
      read().map((e) => (e.seriesId === seriesId ? { ...e, status } : e)),
    );
    void request("/api/watchlist", {
      method: "PATCH",
      body: JSON.stringify({ seriesId, status }),
    });
  };

  const remove = (seriesId: string) => {
    write(read().filter((e) => e.seriesId !== seriesId));
    void request(`/api/watchlist?seriesId=${encodeURIComponent(seriesId)}`, {
      method: "DELETE",
    });
  };

  return { entries, get, add, setStatus, remove };
}
