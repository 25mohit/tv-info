import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, ExternalLink } from "lucide-react";

import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { Section } from "@/components/shared/section";
import { SeriesCard } from "@/components/series/series-card";
import { getPlatformPage } from "@/lib/data";
import { seriesUrl } from "@/lib/entity-url";

export const revalidate = 3600;

// No platform path has to be generated during the build. Returning an empty
// list enables on-demand ISR for the first request to each public slug.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await getPlatformPage((await params).slug);
  return data ? {
    title: `${data.platform.name} TV Shows`,
    description: `Browse ${data.platform.name} series and upcoming scheduled episodes on tvinfo.`,
  } : {};
}

export default async function PlatformPage({ params }: { params: Promise<{ slug: string }> }) {
  const data = await getPlatformPage((await params).slug);
  if (!data) notFound();
  const { platform, series, upcoming } = data;
  return (
    <div className="container-page space-y-10 py-10">
      <Breadcrumbs items={[{ label: "Platforms", href: "/platforms" }, { label: platform.name }]} />
      <header className="rounded-2xl border bg-linear-to-br from-primary/15 via-card to-card p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <p className="text-sm font-medium text-primary">Streaming platform</p>
            <h1 className="font-heading text-4xl font-bold tracking-tight">{platform.name}</h1>
            <p className="text-sm text-muted-foreground">
              {platform.catalogCount} catalog shows · {platform.upcomingCount} upcoming episodes
              {platform.countryName ? ` · ${platform.countryName}` : ""}
            </p>
          </div>
          {platform.officialSite ? (
            <a href={platform.officialSite} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
              Official site <ExternalLink className="size-4" />
            </a>
          ) : null}
        </div>
      </header>

      {upcoming.length ? (
        <Section title="Upcoming schedule">
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            {upcoming.map((entry) => (
              <Link key={entry.id} href={seriesUrl({ slug: entry.seriesSlug, publicId: entry.seriesPublicId })} className="grid gap-2 p-4 transition-colors hover:bg-muted/40 sm:grid-cols-[130px_1fr_auto] sm:items-center">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-primary"><CalendarClock className="size-4" />{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(entry.airstamp))}</span>
                <span><strong className="font-medium">{entry.seriesTitle}</strong><span className="ml-2 text-sm text-muted-foreground">{entry.episodeTitle}</span></span>
                <span className="text-xs text-muted-foreground">{entry.seasonNumber ? `S${entry.seasonNumber}` : ""}{entry.episodeNumber ? ` E${entry.episodeNumber}` : ""}</span>
              </Link>
            ))}
          </div>
        </Section>
      ) : null}

      <Section title={`Series on ${platform.name}`}>
        {series.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {series.map((item) => <SeriesCard key={item.id} series={item} />)}
          </div>
        ) : <div className="rounded-xl border border-dashed py-12 text-center text-muted-foreground">No linked catalog series yet.</div>}
      </Section>
    </div>
  );
}
