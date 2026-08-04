import Link from "next/link";
import Image from "next/image";
import { User } from "lucide-react";

import type { Person } from "@/lib/data/types";
import { personUrl } from "@/lib/entity-url";
import { cn } from "@/lib/utils";

interface PersonCardProps {
  person: Person;
  /** e.g. character name or job */
  subtitle?: string;
  sizes?: string;
  className?: string;
}

export function PersonCard({
  person,
  subtitle,
  sizes = "(min-width: 1024px) 150px, (min-width: 640px) 20vw, 33vw",
  className,
}: PersonCardProps) {
  return (
    <Link
      href={personUrl(person)}
      className={cn(
        "group block space-y-2 rounded-lg outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]",
        className,
      )}
    >
      <div className="relative aspect-3/4 w-full overflow-hidden rounded-lg bg-muted">
        {person.photoUrl ? (
          <Image
            src={person.photoUrl}
            alt={person.name}
            fill
            sizes={sizes}
            className="object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            aria-hidden
            className="flex h-full w-full items-center justify-center"
          >
            <User className="size-8 text-muted-foreground/50" />
          </div>
        )}
      </div>
      <div className="space-y-0.5 px-0.5">
        <h3 className="line-clamp-1 text-sm font-medium leading-snug group-hover:text-primary">
          {person.name}
        </h3>
        {subtitle ? (
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {subtitle}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
