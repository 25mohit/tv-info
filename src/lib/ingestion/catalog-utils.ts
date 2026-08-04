import { randomBytes } from "node:crypto";

export const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const imageUrl = (path?: string | null, size = "original") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;

export const publicId = (kind: "series" | "movie" | "person") =>
  `${kind === "series" ? "ser" : kind === "movie" ? "mov" : "prs"}_${randomBytes(8).toString("base64url")}`;

export function industryTags(kind: "series" | "movie", countries: string[], language?: string) {
  const tags = new Set<string>();
  const has = (country: string) => countries.includes(country);
  if (has("US")) { tags.add("hollywood"); tags.add(kind === "series" ? "american-tv" : "american-cinema"); }
  if (has("GB")) tags.add(kind === "series" ? "british-tv" : "british-cinema");
  if (has("IN")) {
    tags.add(kind === "series" ? "indian-tv" : "indian-cinema");
    const languages: Record<string, string> = { hi: "bollywood", te: "tollywood", ta: "kollywood", ml: "mollywood", kn: "sandalwood" };
    if (language && languages[language]) tags.add(languages[language]);
  }
  if (has("KR")) tags.add(kind === "series" ? "k-drama" : "korean-cinema");
  if (has("JP")) tags.add(kind === "series" ? "japanese-tv" : "japanese-cinema");
  if (has("CN")) tags.add(kind === "series" ? "c-drama" : "chinese-cinema");
  return [...tags];
}
