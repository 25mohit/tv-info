"use client";

import Image from "next/image";
import { Clapperboard } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

interface StillImageProps {
  src?: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}

/** 16:9 episode still / backdrop with an icon fallback. */
export function StillImage({ className, ...props }: StillImageProps) {
  return (
    <div
      className={cn(
        "relative aspect-video w-full overflow-hidden rounded-lg bg-muted",
        className,
      )}
    >
      <StillArtwork key={props.src} {...props} />
    </div>
  );
}

function StillArtwork({ src, alt, sizes, priority }: StillImageProps) {
  const [failed, setFailed] = React.useState(false);

  if (src && !failed) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
        onError={() => setFailed(true)}
      />
    );
  }

  const label = failed && alt.trim() ? alt : undefined;
  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
      className="flex h-full w-full items-center justify-center"
    >
      <Clapperboard className="size-8 text-muted-foreground/50" />
    </div>
  );
}
