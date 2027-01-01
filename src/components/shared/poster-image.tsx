"use client";

import Image from "next/image";
import * as React from "react";

import { cn } from "@/lib/utils";

/** Deterministic hue from a string so fallback posters are stable per title. */
function hueFrom(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

function initialsOf(text: string): string {
  return text
    .split(/\s+/)
    .filter((w) => /^[a-z0-9]/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

interface PosterImageProps {
  src?: string;
  alt: string;
  /** Passed to next/image for responsive loading. */
  sizes: string;
  priority?: boolean;
  className?: string;
}

/**
 * 2:3 poster with a stable gradient fallback when no artwork exists.
 * Always rendered inside an aspect-ratio box → zero layout shift.
 */
export function PosterImage({
  src,
  alt,
  sizes,
  priority,
  className,
}: PosterImageProps) {
  return (
    <div
      className={cn(
        "relative aspect-2/3 w-full overflow-hidden rounded-lg bg-muted",
        className,
      )}
    >
      <PosterArtwork key={src} src={src} alt={alt} sizes={sizes} priority={priority} />
    </div>
  );
}

function PosterArtwork({ src, alt, sizes, priority }: PosterImageProps) {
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

  return (
    <div
      role={failed && alt ? "img" : undefined}
      aria-label={failed ? alt : undefined}
      aria-hidden={!failed || !alt}
      className="flex h-full w-full items-center justify-center"
      style={{
        background: `linear-gradient(135deg, oklch(0.35 0.09 ${hueFrom(alt)}), oklch(0.2 0.06 ${(hueFrom(alt) + 60) % 360}))`,
      }}
    >
      <span className="font-heading text-3xl font-bold text-white/70">
        {initialsOf(alt)}
      </span>
    </div>
  );
}
