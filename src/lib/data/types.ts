/**
 * Domain types for tvinfo.space.
 *
 * These types are the contract between the UI and the data layer. Today they
 * are satisfied by JSON fixtures; in the backend phase the same interface is
 * reimplemented over MongoDB without touching any page or component.
 */

export type SeriesStatus = "airing" | "ended" | "upcoming";

export interface Genre {
  slug: string;
  name: string;
}

export interface Series {
  id: string;
  slug: string;
  title: string;
  overview: string;
  status: SeriesStatus;
  /** ISO date (YYYY-MM-DD) */
  firstAirDate?: string;
  lastAirDate?: string;
  network?: string;
  officialSite?: string;
  genres: string[];
  /** 2:3 poster */
  posterUrl?: string;
  /** 16:9 backdrop */
  backdropUrl?: string;
  /** 0–10 */
  rating?: number;
  runtimeMinutes?: number;
  seasonCount: number;
  episodeCount: number;
  language?: string;
  tvmazeId?: number;
}

export interface Season {
  id: string;
  seriesId: string;
  number: number;
  title?: string;
  overview?: string;
  airDate?: string;
  endDate?: string;
  posterUrl?: string;
  episodeCount: number;
}

export interface Episode {
  id: string;
  seriesId: string;
  seasonNumber: number;
  number: number;
  title: string;
  overview?: string;
  airDate?: string;
  runtimeMinutes?: number;
  /** 16:9 still */
  stillUrl?: string;
  rating?: number;
}

export interface Person {
  id: string;
  slug: string;
  name: string;
  bio?: string;
  birthDate?: string;
  deathDate?: string;
  country?: string;
  gender?: string;
  photoUrl?: string;
  tvmazeId?: number;
}

export type CreditKind = "cast" | "crew";

/**
 * The join between a Person and a Series — the core of the data model.
 * One person holds many credits across many series (and vice versa).
 */
export interface Credit {
  id: string;
  personId: string;
  seriesId: string;
  kind: CreditKind;
  /** cast only */
  characterName?: string;
  /** crew only, e.g. "Creator", "Executive Producer" */
  job?: string;
  /** cast ordering as billed */
  billingOrder?: number;
}

/* ---------- Query params & results ---------- */

export type SeriesSort = "popular" | "title" | "newest" | "rating";

export interface ListSeriesParams {
  genre?: string;
  status?: SeriesStatus;
  sort?: SeriesSort;
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CastMember extends Credit {
  person: Person;
}

export interface CrewMember extends Credit {
  person: Person;
}

export interface FilmographyEntry extends Credit {
  series: Series;
}

export interface SearchResults {
  series: Series[];
  people: Person[];
}
