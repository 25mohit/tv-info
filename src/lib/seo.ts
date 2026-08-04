import type { Episode, Genre, Person, Season, Series } from "@/lib/data/types";
import { episodeUrl, personUrl, seasonUrl, seriesUrl } from "@/lib/entity-url";

export const SITE_URL = "https://tvinfo.space";
export const SITE_NAME = "tvinfo";

const abs = (path: string) => `${SITE_URL}${path}`;

/* ---------- schema.org builders (rendered via <JsonLd />) ---------- */

export function seriesJsonLd(series: Series, genres: Genre[]) {
  return {
    "@context": "https://schema.org",
    "@type": "TVSeries",
    name: series.title,
    description: series.overview,
    url: abs(seriesUrl(series)),
    image: series.posterUrl,
    startDate: series.firstAirDate,
    endDate: series.status === "ended" ? series.lastAirDate : undefined,
    numberOfSeasons: series.seasonCount,
    numberOfEpisodes: series.episodeCount,
    genre: genres.map((g) => g.name),
    inLanguage: series.language,
  };
}

export function seasonJsonLd(series: Series, season: Season) {
  return {
    "@context": "https://schema.org",
    "@type": "TVSeason",
    name: `${series.title} — Season ${season.number}`,
    seasonNumber: season.number,
    description: season.overview,
    url: abs(seasonUrl(series, season.number)),
    image: season.posterUrl ?? series.posterUrl,
    startDate: season.airDate,
    numberOfEpisodes: season.episodeCount,
    partOfSeries: {
      "@type": "TVSeries",
      name: series.title,
      url: abs(seriesUrl(series)),
    },
  };
}

export function episodeJsonLd(series: Series, episode: Episode) {
  return {
    "@context": "https://schema.org",
    "@type": "TVEpisode",
    name: episode.title,
    description: episode.overview,
    url: abs(episodeUrl(series, episode.seasonNumber, episode.number)),
    image: episode.stillUrl,
    episodeNumber: episode.number,
    datePublished: episode.airDate,
    timeRequired: episode.runtimeMinutes
      ? `PT${episode.runtimeMinutes}M`
      : undefined,
    partOfSeason: {
      "@type": "TVSeason",
      seasonNumber: episode.seasonNumber,
      url: abs(seasonUrl(series, episode.seasonNumber)),
    },
    partOfSeries: {
      "@type": "TVSeries",
      name: series.title,
      url: abs(seriesUrl(series)),
    },
  };
}

export function personJsonLd(person: Person) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    url: abs(personUrl(person)),
    image: person.photoUrl,
    birthDate: person.birthDate,
    deathDate: person.deathDate,
    nationality: person.country,
  };
}

export function breadcrumbJsonLd(items: { label: string; href?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.label,
      item: item.href ? abs(item.href) : undefined,
    })),
  };
}
