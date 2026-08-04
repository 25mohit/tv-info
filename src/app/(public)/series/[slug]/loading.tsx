import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function SeriesDetailLoading() {
  return (
    <div>
      <section className="border-b">
        <div className="container-page flex flex-col gap-8 py-10 sm:flex-row lg:py-16">
          <Skeleton className="aspect-2/3 w-40 shrink-0 rounded-lg sm:w-56 lg:w-60" />
          <div className="w-full max-w-3xl space-y-4 py-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </section>
      <div className="container-page space-y-6 py-12">
        <Skeleton className="h-7 w-40" />
        <CardGridSkeleton count={6} />
      </div>
    </div>
  );
}
