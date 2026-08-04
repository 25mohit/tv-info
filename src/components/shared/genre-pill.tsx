import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { Genre } from "@/lib/data/types";

export function GenrePill({ genre }: { genre: Genre }) {
  return (
    <Badge variant="secondary" asChild>
      <Link
        href={`/genre/${genre.slug}`}
        className="transition-colors hover:bg-primary hover:text-primary-foreground"
      >
        {genre.name}
      </Link>
    </Badge>
  );
}
