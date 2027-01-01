import Image from "next/image";
import * as React from "react";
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
      <StillArtwork key={src} src={src} alt={alt} sizes={sizes} priority={priority} />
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

  const described = failed && Boolean(alt);
  return (
    <div
      role={described ? "img" : undefined}
      aria-label={described ? alt : undefined}
      aria-hidden={described ? undefined : true}
      className="flex h-full w-full items-center justify-center"
    >
      <Clapperboard className="size-8 text-muted-foreground/50" />
    </div>
  );
}
