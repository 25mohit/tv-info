import type { Metadata } from "next";

import { PersonCard } from "@/components/person/person-card";
import { getNotablePeople } from "@/lib/data";

export const metadata: Metadata = {
  title: "People",
  description:
    "Actors, creators, and crew across every series on tvinfo — and how their work connects.",
};

export default async function PeoplePage() {
  const people = await getNotablePeople(60);

  return (
    <div className="container-page space-y-8 py-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          People
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          The actors, creators, and crew behind the shows — people appearing in
          multiple series are listed first.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {people.map(({ person, seriesCount }) => (
          <PersonCard
            key={person.id}
            person={person}
            subtitle={seriesCount > 1 ? `${seriesCount} series` : undefined}
          />
        ))}
      </div>
    </div>
  );
}
