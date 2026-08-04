import { Skeleton } from "@/components/ui/skeleton";

export default function PersonLoading() {
  return (
    <div className="container-page space-y-8 py-10">
      <Skeleton className="h-4 w-48" />
      <div className="flex flex-col gap-8 lg:flex-row">
        <div className="shrink-0 space-y-4 lg:w-64">
          <Skeleton className="aspect-3/4 w-44 rounded-xl lg:w-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="w-full flex-1 space-y-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-6 w-40" />
          <div className="space-y-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
