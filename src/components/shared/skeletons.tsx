import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function SeriesCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <Skeleton className="aspect-2/3 w-full rounded-lg" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

export function PersonCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <Skeleton className="aspect-3/4 w-full rounded-lg" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

export function CardGridSkeleton({
  count = 12,
  kind = "series",
}: {
  count?: number;
  kind?: "series" | "person";
}) {
  const Item = kind === "series" ? SeriesCardSkeleton : PersonCardSkeleton;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: count }, (_, i) => (
        <Item key={i} />
      ))}
    </div>
  );
}

export function RailSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="flex gap-4 overflow-hidden pb-2">
      {Array.from({ length: count }, (_, i) => (
        <SeriesCardSkeleton key={i} className="w-36 shrink-0 sm:w-44" />
      ))}
    </div>
  );
}

export function EpisodeRowSkeleton() {
  return (
    <div className="flex gap-4 py-3">
      <Skeleton className="aspect-video w-40 shrink-0 rounded-lg" />
      <div className="flex-1 space-y-2 py-1">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
  );
}
