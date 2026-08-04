import Image from "next/image";
import { Clapperboard } from "lucide-react";

import { cn } from "@/lib/utils";

interface StillImageProps {
  src?: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}

/** 16:9 episode still / backdrop with an icon fallback. */
export function StillImage({
  src,
  alt,
  sizes,
  priority,
  className,
}: StillImageProps) {
  return (
    <div
      className={cn(
        "relative aspect-video w-full overflow-hidden rounded-lg bg-muted",
        className,
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      ) : (
        <div
          aria-hidden
          className="flex h-full w-full items-center justify-center"
        >
          <Clapperboard className="size-8 text-muted-foreground/50" />
        </div>
      )}
    </div>
  );
}
