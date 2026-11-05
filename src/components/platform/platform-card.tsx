import Link from "next/link";
import { CalendarClock, Tv2 } from "lucide-react";

import type { StreamingPlatform } from "@/lib/data/types";

function hueFrom(value: string) {
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

export function PlatformCard({ platform }: { platform: StreamingPlatform }) {
  const hue = hueFrom(platform.name);
  return (
    <Link
      href={`/platform/${platform.slug}`}
      className="group overflow-hidden rounded-xl border bg-card outline-none transition hover:-translate-y-0.5 hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div
        className="flex aspect-[16/8] items-center justify-center border-b"
        style={{ background: `linear-gradient(135deg, oklch(0.30 0.11 ${hue}), oklch(0.17 0.06 ${(hue + 65) % 360}))` }}
      >
        <span className="px-5 text-center font-heading text-2xl font-bold tracking-tight text-white/90">{platform.name}</span>
      </div>
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-heading font-semibold group-hover:text-primary">{platform.name}</h2>
          {platform.countryCode ? <span className="text-xs text-muted-foreground">{platform.countryCode}</span> : null}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Tv2 className="size-3.5" />{platform.catalogCount} shows</span>
          <span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5" />{platform.upcomingCount} upcoming</span>
        </div>
      </div>
    </Link>
  );
}
