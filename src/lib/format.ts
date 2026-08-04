import type { Series } from "@/lib/data/types";

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDate(iso?: string): string | undefined {
  if (!iso) return undefined;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return undefined;
  return DATE_FORMAT.format(date);
}

export function yearOf(iso?: string): string | undefined {
  return iso?.slice(0, 4);
}

/** "2008–2013", "2022–present", or a single year. */
export function yearRange(series: Series): string | undefined {
  const start = yearOf(series.firstAirDate);
  if (!start) return undefined;
  if (series.status === "airing") return `${start}–present`;
  const end = yearOf(series.lastAirDate);
  return end && end !== start ? `${start}–${end}` : start;
}

export function formatRuntime(minutes?: number): string | undefined {
  if (!minutes) return undefined;
  return `${minutes} min`;
}

export function seasonLabel(count: number): string {
  return `${count} season${count === 1 ? "" : "s"}`;
}

export function episodeLabel(count: number): string {
  return `${count} episode${count === 1 ? "" : "s"}`;
}

/** "S2 E5" */
export function episodeCode(seasonNumber: number, number: number): string {
  return `S${seasonNumber} E${number}`;
}
