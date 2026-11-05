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
  /** Stable, opaque identifier used in public URLs. */
  publicId: string;
  slug: string;
  title: string;
  overview: string;
  status: SeriesStatus;
  /** ISO date (YYYY-MM-DD) */
  firstAirDate?: string;
  lastAirDate?: string;
  network?: string;
  /** Streaming service supplied by TVmaze, distinct from a broadcast network. */
  webChannel?: {
    tvmazeId?: number;
    name: string;
    slug: string;
    countryCode?: string;
    countryName?: string;
    officialSite?: string;
  };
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
  /** ISO 3166-1 alpha-2 country codes, e.g. US, IN, KR. */
  originCountries?: string[];
  /** ISO 3166-1 alpha-2 production-country codes. */
  productionCountries?: string[];
  productionCompanies?: string[];
  /** ISO 639-1 codes or TMDB language names. */
  spokenLanguages?: string[];
  /** Editable normalized labels, e.g. hollywood, k-drama. */
  industryTags?: string[];
  tvmazeId?: number;
  tmdbId?: number;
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
  tmdbId?: number;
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
  tmdbId?: number;
}

export interface Person {
  id: string;
  /** Stable, opaque identifier used in public URLs. */
  publicId: string;
  slug: string;
  name: string;
  bio?: string;
  birthDate?: string;
  deathDate?: string;
  country?: string;
  gender?: string;
  photoUrl?: string;
  tvmazeId?: number;
  tmdbId?: number;
}

export type MovieStatus = "released" | "upcoming";

export interface Movie {
  id: string;
  /** Stable, opaque identifier used in public URLs. */
  publicId: string;
  slug: string;
  title: string;
  overview: string;
  status: MovieStatus;
  releaseDate?: string;
  studio?: string;
  genres: string[];
  posterUrl?: string;
  backdropUrl?: string;
  rating?: number;
  runtimeMinutes?: number;
  language?: string;
  originCountries?: string[];
  productionCountries?: string[];
  productionCompanies?: string[];
  spokenLanguages?: string[];
  industryTags?: string[];
  tmdbId?: number;
}

export type CreditKind = "cast" | "crew";

/**
 * The join between a Person and a Series — the core of the data model.
 * One person holds many credits across many series (and vice versa).
 */
export interface Credit {
  id: string;
  personId: string;
  entityType: "series" | "movie";
  entityId: string;
  /** Legacy denormalized parent fields retained during migration. */
  seriesId?: string;
  movieId?: string;
  kind: CreditKind;
  /** cast only */
  characterName?: string;
  /** crew only, e.g. "Creator", "Executive Producer" */
  job?: string;
  /** cast ordering as billed */
  billingOrder?: number;
  /** Stable upstream credit identifier when supplied by TMDB. */
  tmdbCreditId?: string;
}

/* ---------- Query params & results ---------- */

export type SeriesSort = "popular" | "title" | "newest" | "rating";
export type MovieSort = "popular" | "title" | "newest" | "rating";

export interface ListSeriesParams {
  genre?: string;
  status?: SeriesStatus;
  originCountry?: string;
  language?: string;
  industry?: string;
  sort?: SeriesSort;
  page?: number;
  pageSize?: number;
}

export interface ListMoviesParams {
  genre?: string;
  status?: MovieStatus;
  year?: number;
  originCountry?: string;
  language?: string;
  industry?: string;
  sort?: MovieSort;
  page?: number;
  pageSize?: number;
}

export interface CatalogClassificationOptions {
  countries: string[];
  languages: string[];
  industries: string[];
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

export type FilmographyEntry = Credit & (
  | { entityType: "series"; entity: Series; series: Series }
  | { entityType: "movie"; entity: Movie; movie: Movie }
);

export interface SearchResults {
  series: Series[];
  people: Person[];
  movies: Movie[];
}

export type PeopleSort = "connected" | "name" | "birth-newest" | "birth-oldest";

export interface ListPeopleParams {
  q?: string;
  gender?: string;
  country?: string;
  creditKind?: CreditKind;
  seriesId?: string;
  minSeries?: number;
  withPhoto?: boolean;
  sort?: PeopleSort;
  page?: number;
  pageSize?: number;
}

export interface PersonListItem {
  person: Person;
  seriesCount: number;
  movieCount: number;
  creditCount: number;
  creditKinds: CreditKind[];
}

export interface PeopleFilterOptions {
  countries: string[];
  genders: string[];
  series: Pick<Series, "id" | "title">[];
}

export interface TrendingContentItem {
  entityType: "series" | "movie" | "person";
  id: string;
  publicId: string;
  slug: string;
  title: string;
  imageUrl?: string;
  subtitle?: string;
  views: number;
  likes: number;
  score: number;
}

export interface UpcomingReleaseItem extends TrendingContentItem {
  entityType: "series" | "movie";
  releaseDate?: string;
}

export interface PlatformContentGroup {
  name: string;
  slug: string;
  catalogCount: number;
  views: number;
  likes: number;
  items: TrendingContentItem[];
}

export interface StreamingPlatform {
  id: string;
  tvmazeId?: number;
  name: string;
  slug: string;
  countryCode?: string;
  countryName?: string;
  officialSite?: string;
  catalogCount: number;
  upcomingCount: number;
  updatedAt?: Date | string;
}

export type PlatformSort = "popular" | "name" | "upcoming";

export interface ListPlatformsParams {
  q?: string;
  country?: string;
  sort?: PlatformSort;
  page?: number;
  pageSize?: number;
}

export interface ScheduleEntry {
  id: string;
  tvmazeEpisodeId: number;
  airDate: string;
  airTime?: string;
  airstamp: string;
  runtimeMinutes?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle: string;
  isSeasonPremiere: boolean;
  isSeriesPremiere: boolean;
  seriesId: string;
  seriesPublicId: string;
  seriesSlug: string;
  seriesTitle: string;
  posterUrl?: string;
  imageUrl?: string;
  rating?: number;
  network?: string;
  platform?: Pick<
    StreamingPlatform,
    "id" | "tvmazeId" | "name" | "slug" | "countryCode" | "countryName"
  >;
}

export interface PlatformPageData {
  platform: StreamingPlatform;
  series: Series[];
  upcoming: ScheduleEntry[];
}

export interface CuratedCollectionRef {
  entityType: TrendingContentItem["entityType"];
  entityId: string;
}

export interface CuratedCollection {
  id: string;
  slug: string;
  title: string;
  description?: string;
  enabled: boolean;
  order: number;
  entityRefs: CuratedCollectionRef[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ResolvedCuratedCollection
  extends Omit<CuratedCollection, "entityRefs"> {
  items: TrendingContentItem[];
}
