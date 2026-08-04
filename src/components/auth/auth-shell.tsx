import Image from "next/image";
import Link from "next/link";
import { Tv } from "lucide-react";

import { getFeaturedSeries } from "@/lib/data";

/**
 * Split auth layout: cinematic backdrop panel (from the catalog itself) on
 * the left, form on the right. The panel collapses on mobile.
 */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const featured = await getFeaturedSeries();
  const visual = featured.find((s) => s.backdropUrl);

  return (
    <div className="container-page py-10 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border bg-card lg:grid-cols-[1.1fr_1fr]">
        <div className="relative hidden lg:block">
          {visual?.backdropUrl ? (
            <Image
              src={visual.backdropUrl}
              alt=""
              aria-hidden
              fill
              sizes="560px"
              className="object-cover"
            />
          ) : null}
          <div
            aria-hidden
            className="absolute inset-0 bg-linear-to-t from-black/85 via-black/40 to-black/15"
          />
          <Link
            href="/"
            className="absolute left-8 top-8 flex items-center gap-2.5 font-heading text-lg font-bold tracking-tight text-white"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
              <Tv className="size-4.5" aria-hidden />
            </span>
            tvinfo
          </Link>
          <div className="absolute inset-x-0 bottom-0 space-y-3 p-8 text-white">
            <p className="font-heading text-3xl font-bold leading-tight">
              Every show. Every episode.
              <br />
              Everyone who made them.
            </p>
            {visual ? (
              <p className="text-sm text-white/60">
                Pictured: {visual.title}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center justify-center p-6 py-10 sm:p-10">
          {children}
        </div>
      </div>
    </div>
  );
}
