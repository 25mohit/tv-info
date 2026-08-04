import { SeriesCard } from "@/components/series/series-card";
import type { Series } from "@/lib/data/types";

export function SeriesGrid({ series }: { series: Series[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {series.map((s) => (
        <SeriesCard key={s.id} series={s} />
      ))}
    </div>
  );
}
