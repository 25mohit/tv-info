import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { Genre } from "@/lib/data/types";

export function GenrePill({ genre }: { genre: Genre }) {
  return (
    <Badge variant="secondary" asChild>
      <Link
        href={`/genre/${genre.slug}`}
        className="hover:bg-primary hover:text-primary-foreground active:scale-90"
      >
        {genre.name}
      </Link>
    </Badge>
  );
}
