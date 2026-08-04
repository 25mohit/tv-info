import type { Metadata } from "next";
import { Suspense } from "react";

import {
  PeopleBrowse,
  type PeopleSearchParams,
} from "@/components/person/people-browse";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { getPeopleFilterOptions } from "@/lib/data";

export const metadata: Metadata = {
  title: "People",
  description:
    "Actors, creators, and crew across every series on tvinfo — and how their work connects.",
};

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: PeopleSearchParams;
}) {
  const options = await getPeopleFilterOptions();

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

      <Suspense fallback={<CardGridSkeleton count={36} />}>
        <PeopleBrowse searchParams={searchParams} options={options} />
      </Suspense>
    </div>
  );
}
