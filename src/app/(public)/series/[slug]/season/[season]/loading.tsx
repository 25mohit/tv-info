import { EpisodeRowSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function SeasonLoading() {
  return (
    <div className="container-page space-y-8 py-10">
      <Skeleton className="h-4 w-64" />
      <div className="flex gap-6">
        <Skeleton className="aspect-2/3 w-32 shrink-0 rounded-lg sm:w-40" />
        <div className="w-full max-w-2xl space-y-3 py-2">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
      <div className="divide-y">
        {Array.from({ length: 6 }, (_, i) => (
          <EpisodeRowSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
