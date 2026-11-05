export type WatchStatus = "watching" | "planned" | "completed";

export interface WatchlistEntry {
  entityType?: "series" | "movie";
  entityId?: string;
  /** Retained for migration from the original series-only store. */
  seriesId?: string;
  slug: string;
  publicId?: string;
  title: string;
  posterUrl?: string;
  status: WatchStatus;
  addedAt: number;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type FetchLike = typeof fetch;

export const GUEST_WATCHLIST_KEY = "tvinfo.watchlist.v1";
export const accountWatchlistKey = (userId: string) =>
  `tvinfo.watchlist.account.v1.${encodeURIComponent(userId)}`;

const EMPTY: WatchlistEntry[] = [];

export function watchlistIdentity(entry: Pick<WatchlistEntry, "entityType" | "entityId" | "seriesId">) {
  const type = entry.entityType ?? "series";
  const id = entry.entityId ?? entry.seriesId ?? "";
  return `${type}:${id}`;
}

function normalizedEntry(entry: WatchlistEntry): WatchlistEntry | null {
  const entityType = entry.entityType ?? "series";
  const entityId = entry.entityId ?? entry.seriesId;
  if (!entityId || !entry.slug || !entry.title) return null;
  return {
    ...entry,
    entityType,
    entityId,
    ...(entityType === "series" ? { seriesId: entityId } : { seriesId: undefined }),
  };
}

function parseEntries(raw: string | null): WatchlistEntry[] {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value.flatMap((entry) => {
          const normalized = normalizedEntry(entry as WatchlistEntry);
          return normalized ? [normalized] : [];
        })
      : EMPTY;
  } catch {
    return EMPTY;
  }
}

function sameEntry(left: WatchlistEntry, right: WatchlistEntry) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export class WatchlistStore {
  private activeUserId: string | null = null;
  private activation = 0;
  private syncedActivation = -1;
  private activeSync: { activation: number; promise: Promise<boolean> } | null = null;
  private readonly cache = new Map<string, WatchlistEntry[]>();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly storage: StorageLike,
    private readonly fetcher: FetchLike,
  ) {}

  private key(userId = this.activeUserId) {
    return userId ? accountWatchlistKey(userId) : GUEST_WATCHLIST_KEY;
  }

  private readKey(key: string) {
    const cached = this.cache.get(key);
    if (cached) return cached;
    const entries = parseEntries(this.storage.getItem(key));
    this.cache.set(key, entries);
    return entries;
  }

  private writeKey(key: string, entries: WatchlistEntry[]) {
    this.cache.set(key, entries);
    try {
      if (entries.length) this.storage.setItem(key, JSON.stringify(entries));
      else this.storage.removeItem(key);
    } catch {
      // The in-memory state remains usable when browser storage is unavailable.
    }
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }

  private async request(userId: string, path: string, init?: RequestInit) {
    try {
      return await this.fetcher(path, {
        ...init,
        headers: {
          "content-type": "application/json",
          "x-watchlist-user-id": userId,
          ...init?.headers,
        },
      });
    } catch {
      return null;
    }
  }

  private clearMergedGuestSnapshot(snapshot: WatchlistEntry[]) {
    if (!snapshot.length) return;
    const merged = new Map(snapshot.map((entry) => [watchlistIdentity(entry), entry]));
    const remaining = this.readKey(GUEST_WATCHLIST_KEY).filter((entry) => {
      const original = merged.get(watchlistIdentity(entry));
      return !original || !sameEntry(original, entry);
    });
    this.writeKey(GUEST_WATCHLIST_KEY, remaining);
  }

  private async syncAccount(userId: string): Promise<boolean> {
    const guestSnapshot = [...this.readKey(GUEST_WATCHLIST_KEY)];
    const initialResponse = await this.request(userId, "/api/watchlist");
    if (!initialResponse?.ok) return false;

    const initialPayload = (await initialResponse.json()) as { entries?: WatchlistEntry[] };
    if (!Array.isArray(initialPayload.entries)) return false;
    let serverEntries = initialPayload.entries;
    const serverIds = new Set(serverEntries.map(watchlistIdentity));
    const newGuestEntries = guestSnapshot.filter((entry) => !serverIds.has(watchlistIdentity(entry)));

    if (newGuestEntries.length) {
      const mergeResponse = await this.request(userId, "/api/watchlist?merge=guest", {
        method: "POST",
        body: JSON.stringify({ entries: newGuestEntries }),
      });
      if (!mergeResponse?.ok) return false;

      // The insert-only write has completed for this exact authenticated user.
      // Clear only the unchanged guest snapshot now so a logout between this
      // response and the confirmation GET cannot later upload it to another
      // account. Keep a scoped provisional copy if that GET is interrupted.
      this.writeKey(accountWatchlistKey(userId), [...serverEntries, ...newGuestEntries]);
      this.clearMergedGuestSnapshot(guestSnapshot);

      // Refetch after the insert-only merge so concurrent server changes remain
      // authoritative and are never replaced by a stale browser snapshot.
      const finalResponse = await this.request(userId, "/api/watchlist");
      if (!finalResponse?.ok) return false;
      const finalPayload = (await finalResponse.json()) as { entries?: WatchlistEntry[] };
      if (!Array.isArray(finalPayload.entries)) return false;
      serverEntries = finalPayload.entries;
    }

    this.writeKey(accountWatchlistKey(userId), serverEntries);
    if (!newGuestEntries.length) this.clearMergedGuestSnapshot(guestSnapshot);
    return true;
  }

  getSnapshot = () => this.readKey(this.key());

  getServerSnapshot = () => EMPTY;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  handleStorageChange(key: string | null) {
    if (!key || key === GUEST_WATCHLIST_KEY || key.startsWith("tvinfo.watchlist.account.v1.")) {
      if (key) this.cache.delete(key);
      else this.cache.clear();
      if (!key || key === this.key()) this.emit();
    }
  }

  setActiveUser(userId: string | null): Promise<boolean> {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
      this.activation += 1;
      this.syncedActivation = -1;
      this.activeSync = null;
      this.emit();
    }
    if (!userId) return Promise.resolve(true);
    if (this.syncedActivation === this.activation) return Promise.resolve(true);
    if (this.activeSync?.activation === this.activation) return this.activeSync.promise;

    const activation = this.activation;
    const promise = this.syncAccount(userId).then((success) => {
      if (success && this.activation === activation && this.activeUserId === userId) {
        this.syncedActivation = activation;
      }
      return success;
    }).finally(() => {
      if (this.activeSync?.activation === activation) this.activeSync = null;
    });
    this.activeSync = { activation, promise };
    return promise;
  }

  add(
    series: Omit<WatchlistEntry, "status" | "addedAt">,
    status: WatchStatus = "planned",
  ) {
    const userId = this.activeUserId;
    const key = this.key(userId);
    const previous = this.readKey(key);
    const entry = normalizedEntry({ ...series, status, addedAt: Date.now() });
    if (!entry) return;
    const identity = watchlistIdentity(entry);
    this.writeKey(key, [...previous.filter((item) => watchlistIdentity(item) !== identity), entry]);
    if (userId) void this.persistOrRollback(userId, key, previous, entry, "/api/watchlist", {
      method: "POST",
      body: JSON.stringify(entry),
    });
  }

  setStatus(entityId: string, status: WatchStatus, entityType: "series" | "movie" = "series") {
    const userId = this.activeUserId;
    const key = this.key(userId);
    const previous = this.readKey(key);
    const identity = `${entityType}:${entityId}`;
    const next = previous.map((entry) => watchlistIdentity(entry) === identity ? { ...entry, status } : entry);
    this.writeKey(key, next);
    const optimistic = next.find((entry) => watchlistIdentity(entry) === identity);
    if (userId && optimistic) void this.persistOrRollback(userId, key, previous, optimistic, "/api/watchlist", {
      method: "PATCH",
      body: JSON.stringify({ entityType, entityId, status }),
    });
  }

  remove(entityId: string, entityType: "series" | "movie" = "series") {
    const userId = this.activeUserId;
    const key = this.key(userId);
    const previous = this.readKey(key);
    const identity = `${entityType}:${entityId}`;
    this.writeKey(key, previous.filter((entry) => watchlistIdentity(entry) !== identity));
    if (userId) void this.persistRemovalOrRollback(userId, key, previous, entityId, entityType);
  }

  private async persistOrRollback(
    userId: string,
    key: string,
    previous: WatchlistEntry[],
    optimistic: WatchlistEntry,
    path: string,
    init: RequestInit,
  ) {
    const response = await this.request(userId, path, init);
    if (response?.ok) return;
    const current = this.readKey(key);
    const currentEntry = current.find((entry) => watchlistIdentity(entry) === watchlistIdentity(optimistic));
    if (currentEntry && sameEntry(currentEntry, optimistic)) this.writeKey(key, previous);
  }

  private async persistRemovalOrRollback(
    userId: string,
    key: string,
    previous: WatchlistEntry[],
    entityId: string,
    entityType: "series" | "movie",
  ) {
    const response = await this.request(
      userId,
      `/api/watchlist?entityType=${entityType}&entityId=${encodeURIComponent(entityId)}`,
      { method: "DELETE" },
    );
    if (response?.ok) return;
    const current = this.readKey(key);
    if (!current.some((entry) => watchlistIdentity(entry) === `${entityType}:${entityId}`)) this.writeKey(key, previous);
  }
}
