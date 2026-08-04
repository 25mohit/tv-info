/**
 * One-time fixture generator for the frontend-only phase.
 *
 * Pulls real series data from the TVmaze API (CC BY-SA, attribution in the
 * site footer) and normalizes it into the domain shape defined in
 * src/lib/data/types.ts. The app itself never talks to TVmaze — it only reads
 * the JSON this script writes to src/lib/data/mock/fixtures/.
 *
 * Usage: node scripts/generate-fixtures.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const SHOW_IDS = [
  169, // Breaking Bad
  618, // Better Call Saul
  82, // Game of Thrones
  44778, // House of the Dragon
  2993, // Stranger Things
  526, // The Office (US)
  174, // Parks and Recreation
  38963, // The Mandalorian
  46562, // The Last of Us
  44933, // Severance
  54198, // The Bear
  17861, // Dark
  23470, // Succession
  5, // True Detective
];

const MAX_CAST_PER_SHOW = 15;
const MAX_EXEC_PRODUCERS = 4;
const CREW_JOBS = new Set(["Creator", "Developer", "Showrunner"]);

const OUT_DIR = path.join(
  import.meta.dirname,
  "..",
  "src",
  "lib",
  "data",
  "mock",
  "fixtures",
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (res.status === 429) {
      await sleep(3000 * attempt);
      continue;
    }
    throw new Error(`${res.status} ${res.statusText} for ${url}`);
  }
  throw new Error(`Rate-limited after retries: ${url}`);
}

const stripHtml = (html) =>
  html
    ? html
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : undefined;

const slugify = (s) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const STATUS_MAP = {
  Running: "airing",
  Ended: "ended",
  "To Be Determined": "airing",
  "In Development": "upcoming",
};

const series = [];
const seasons = [];
const episodes = [];
const credits = [];
const peopleById = new Map(); // tvmaze person id -> Person
const personSlugs = new Set();
const seriesSlugs = new Set();

function uniqueSlug(base, taken, fallbackId) {
  let slug = base || `item-${fallbackId}`;
  if (taken.has(slug)) slug = `${slug}-${fallbackId}`;
  taken.add(slug);
  return slug;
}

function upsertPerson(p) {
  const existing = peopleById.get(p.id);
  if (existing) return existing;
  const slug = uniqueSlug(slugify(p.name), personSlugs, p.id);
  const person = {
    id: slug,
    slug,
    name: p.name,
    birthDate: p.birthday ?? undefined,
    deathDate: p.deathday ?? undefined,
    country: p.country?.name ?? undefined,
    gender: p.gender ?? undefined,
    photoUrl: p.image?.original ?? undefined,
    tvmazeId: p.id,
  };
  peopleById.set(p.id, person);
  return person;
}

for (const showId of SHOW_IDS) {
  const show = await fetchJson(
    `https://api.tvmaze.com/shows/${showId}?embed[]=seasons&embed[]=episodes&embed[]=cast&embed[]=crew&embed[]=images`,
  );
  const slug = uniqueSlug(slugify(show.name), seriesSlugs, show.id);

  const allImages = show._embedded?.images ?? [];
  const background = allImages.find((i) => i.type === "background");

  const regularEpisodes = (show._embedded?.episodes ?? []).filter(
    (e) => e.type === "regular" && e.season != null && e.number != null,
  );
  const realSeasons = (show._embedded?.seasons ?? []).filter(
    (s) => s.number > 0,
  );

  series.push({
    id: slug,
    slug,
    title: show.name,
    overview: stripHtml(show.summary) ?? "",
    status: STATUS_MAP[show.status] ?? "airing",
    firstAirDate: show.premiered ?? undefined,
    lastAirDate: show.ended ?? undefined,
    network: show.network?.name ?? show.webChannel?.name ?? undefined,
    officialSite: show.officialSite ?? undefined,
    genres: (show.genres ?? []).map(slugify),
    posterUrl: show.image?.original ?? undefined,
    backdropUrl: background?.resolutions?.original?.url ?? undefined,
    rating: show.rating?.average ?? undefined,
    runtimeMinutes: show.averageRuntime ?? show.runtime ?? undefined,
    seasonCount: realSeasons.length,
    episodeCount: regularEpisodes.length,
    language: show.language ?? undefined,
    tvmazeId: show.id,
  });

  for (const s of realSeasons) {
    const epsInSeason = regularEpisodes.filter((e) => e.season === s.number);
    seasons.push({
      id: `${slug}-s${s.number}`,
      seriesId: slug,
      number: s.number,
      title: s.name || undefined,
      overview: stripHtml(s.summary),
      airDate: s.premiereDate ?? undefined,
      endDate: s.endDate ?? undefined,
      posterUrl: s.image?.original ?? undefined,
      episodeCount: s.episodeOrder ?? epsInSeason.length,
    });
  }

  for (const e of regularEpisodes) {
    episodes.push({
      id: `${slug}-s${e.season}e${e.number}`,
      seriesId: slug,
      seasonNumber: e.season,
      number: e.number,
      title: e.name,
      overview: stripHtml(e.summary),
      airDate: e.airdate || undefined,
      runtimeMinutes: e.runtime ?? undefined,
      stillUrl: e.image?.original ?? undefined,
      rating: e.rating?.average ?? undefined,
    });
  }

  const seenCastPersons = new Set();
  let billing = 0;
  for (const c of show._embedded?.cast ?? []) {
    if (seenCastPersons.size >= MAX_CAST_PER_SHOW) break;
    if (seenCastPersons.has(c.person.id)) continue; // keep first-billed character
    seenCastPersons.add(c.person.id);
    const person = upsertPerson(c.person);
    credits.push({
      id: `${slug}-${person.id}-cast`,
      personId: person.id,
      seriesId: slug,
      kind: "cast",
      characterName: c.character?.name ?? undefined,
      billingOrder: billing++,
    });
  }

  const seenCrew = new Set();
  let execCount = 0;
  for (const c of show._embedded?.crew ?? []) {
    const job = c.type;
    const isCore = CREW_JOBS.has(job);
    const isExec = job === "Executive Producer";
    if (!isCore && !isExec) continue;
    if (isExec && execCount >= MAX_EXEC_PRODUCERS) continue;
    const key = `${c.person.id}:${job}`;
    if (seenCrew.has(key)) continue;
    seenCrew.add(key);
    if (isExec) execCount++;
    const person = upsertPerson(c.person);
    credits.push({
      id: `${slug}-${person.id}-crew-${slugify(job)}`,
      personId: person.id,
      seriesId: slug,
      kind: "crew",
      job,
    });
  }

  console.log(
    `✓ ${show.name}: ${realSeasons.length} seasons, ${regularEpisodes.length} episodes, ${seenCastPersons.size} cast`,
  );
  await sleep(600); // stay well under TVmaze rate limits
}

const people = [...peopleById.values()];

// Surface the cross-series mapping the product is built around.
const multiSeries = people
  .map((p) => ({
    name: p.name,
    shows: [...new Set(credits.filter((c) => c.personId === p.id).map((c) => c.seriesId))],
  }))
  .filter((x) => x.shows.length > 1);
console.log(`\nPeople appearing in 2+ series: ${multiSeries.length}`);
for (const m of multiSeries) console.log(`  ${m.name}: ${m.shows.join(", ")}`);

await mkdir(OUT_DIR, { recursive: true });
const write = (name, data) =>
  writeFile(path.join(OUT_DIR, name), JSON.stringify(data, null, 1));
await write("series.json", series);
await write("seasons.json", seasons);
await write("episodes.json", episodes);
await write("people.json", people);
await write("credits.json", credits);
await write("meta.json", {
  generatedAt: new Date().toISOString(),
  source: "TVmaze API (https://www.tvmaze.com) — CC BY-SA",
  counts: {
    series: series.length,
    seasons: seasons.length,
    episodes: episodes.length,
    people: people.length,
    credits: credits.length,
  },
});

console.log(
  `\nWrote fixtures: ${series.length} series, ${seasons.length} seasons, ${episodes.length} episodes, ${people.length} people, ${credits.length} credits`,
);
