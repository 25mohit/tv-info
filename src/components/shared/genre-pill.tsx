import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { Genre } from "@/lib/data/types";

export function GenrePill({ genre }: { genre: Genre }) {
  return (
    <Badge
      variant="secondary"
      asChild
      className="hover:!bg-primary hover:!text-primary-foreground focus-visible:!bg-primary focus-visible:!text-primary-foreground"
    >
      <Link
        href={`/genre/${genre.slug}`}
        className="active:scale-90"
      >
        {genre.name}
      </Link>
    </Badge>
  );
}
