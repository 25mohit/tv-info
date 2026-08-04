import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

export function RatingBadge({
  rating,
  className,
}: {
  rating?: number;
  className?: string;
}) {
  if (!rating) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-sm font-medium",
        className,
      )}
      aria-label={`Rated ${rating.toFixed(1)} out of 10`}
    >
      <Star className="size-3.5 fill-primary text-primary" aria-hidden />
      {rating.toFixed(1)}
    </span>
  );
}
