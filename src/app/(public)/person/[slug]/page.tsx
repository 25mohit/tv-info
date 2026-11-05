import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { User } from "lucide-react";

import { FilmographyList } from "@/components/person/filmography-list";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ExpandableText } from "@/components/shared/expandable-text";
import { JsonLd } from "@/components/shared/json-ld";
import { EntityEngagement } from "@/components/shared/entity-engagement";
import {
  getAllPersonSlugs,
  getFilmography,
  getPersonByPublicId,
  getPersonBySlug,
} from "@/lib/data";
import { personUrl } from "@/lib/entity-url";
import { formatDate } from "@/lib/format";
import { personJsonLd } from "@/lib/seo";

type PersonRouteParams = { slug: string; publicId?: string };

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllPersonSlugs()).map((slug) => ({ slug }));
}

async function resolvePerson({ slug, publicId }: PersonRouteParams) {
  return publicId ? getPersonByPublicId(publicId) : getPersonBySlug(slug);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<PersonRouteParams>;
}): Promise<Metadata> {
  const person = await resolvePerson(await params);
  if (!person) return {};
  return {
    title: person.name,
    description: `${person.name} on tvinfo — every series, role, and credit in one place.`,
    openGraph: {
      title: `${person.name} · tvinfo`,
      images: person.photoUrl ? [person.photoUrl] : undefined,
    },
  };
}

export default async function PersonPage({
  params,
}: {
  params: Promise<PersonRouteParams>;
}) {
  const routeParams = await params;
  const person = await resolvePerson(routeParams);
  if (!person) notFound();
  if (!routeParams.publicId || routeParams.slug !== person.slug) {
    redirect(personUrl(person));
  }

  const filmography = await getFilmography(person.id);
  const acting = filmography.filter((f) => f.kind === "cast");
  const production = filmography.filter((f) => f.kind === "crew");
  const distinctTitles = new Set(filmography.flatMap((entry) => {
    const legacy = entry as unknown as {
      entityType?: "series" | "movie";
      entityId?: string;
      movieId?: string;
      seriesId?: string;
    };
    const entityId = legacy.entityId ?? legacy.movieId ?? legacy.seriesId;
    if (!entityId) return [];
    return [`${legacy.entityType ?? (legacy.movieId ? "movie" : "series")}:${entityId}`];
  })).size;

  const facts: { label: string; value?: string }[] = [
    {
      label: "Born",
      value: [formatDate(person.birthDate), person.country]
        .filter(Boolean)
        .join(" · "),
    },
    { label: "Died", value: formatDate(person.deathDate) },
    { label: "Gender", value: person.gender },
    { label: "Public ID", value: person.publicId },
  ].filter((f) => f.value);

  return (
    <div className="container-page space-y-8 py-10">
      <JsonLd data={personJsonLd(person)} />
      <Breadcrumbs
        items={[
          { label: "People", href: "/people" },
          { label: person.name },
        ]}
      />

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Profile column */}
        <aside className="shrink-0 space-y-4 lg:sticky lg:top-32 lg:w-64 lg:self-start">
          <div className="relative aspect-3/4 w-44 overflow-hidden rounded-xl bg-muted lg:w-full">
            {person.photoUrl ? (
              <Image
                src={person.photoUrl}
                alt={person.name}
                fill
                priority
                sizes="(min-width: 1024px) 256px, 176px"
                className="object-cover object-top"
              />
            ) : (
              <div
                aria-hidden
                className="flex h-full w-full items-center justify-center"
              >
                <User className="size-12 text-muted-foreground/50" />
              </div>
            )}
          </div>
          {facts.length > 0 ? (
            <dl className="space-y-2 text-sm">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="font-medium text-muted-foreground">
                    {fact.label}
                  </dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </aside>

        {/* Filmography column */}
        <div className="min-w-0 flex-1 space-y-8">
          <header className="space-y-2">
            <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              {person.name}
            </h1>
            {person.bio ? (
              <ExpandableText lines={6}>{person.bio}</ExpandableText>
            ) : null}
            {distinctTitles > 0 ? (
              <Badge variant="secondary">
                {distinctTitles} linked {distinctTitles === 1 ? "title" : "titles"}
              </Badge>
            ) : null}
            <EntityEngagement
              entityType="person"
              entityId={person.id}
              publicId={person.publicId}
            />
          </header>

          <FilmographyList title="Acting" entries={acting} categorized />
          <FilmographyList title="Production" entries={production} />
        </div>
      </div>
    </div>
  );
}
