import "server-only";

import { createHash, randomBytes } from "node:crypto";

export type PublicEntityKind = "person" | "series" | "movie";

const PREFIX: Record<PublicEntityKind, string> = {
  person: "prs",
  series: "ser",
  movie: "mov",
};

/** Creates an opaque, URL-safe ID for newly created catalog entities. */
export function createPublicId(kind: PublicEntityKind): string {
  return `${PREFIX[kind]}_${randomBytes(8).toString("base64url")}`;
}

/** Stable IDs for catalog records that existed before public IDs were added. */
export function legacyPublicId(
  kind: PublicEntityKind,
  internalId: string,
): string {
  const digest = createHash("sha256")
    .update(`tvinfo:${kind}:${internalId}`)
    .digest("base64url")
    .slice(0, 11);
  return `${PREFIX[kind]}_${digest}`;
}
