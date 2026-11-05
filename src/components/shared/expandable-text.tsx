"use client";

import { useId, useState } from "react";

import { cn } from "@/lib/utils";

const lineClampClasses = {
  4: "line-clamp-4",
  5: "line-clamp-5",
  6: "line-clamp-6",
} as const;

type ExpandableTextProps = {
  children: string;
  className?: string;
  lines?: keyof typeof lineClampClasses;
};

export function ExpandableText({
  children,
  className,
  lines = 6,
}: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const text = children.trim();
  const canExpand = text.length > 360;

  return (
    <div className={cn("max-w-3xl", className)}>
      <p
        id={contentId}
        className={cn(
          "leading-relaxed text-foreground/85",
          canExpand && !expanded && lineClampClasses[lines],
        )}
      >
        {text}
      </p>
      {canExpand ? (
        <button
          type="button"
          aria-controls={contentId}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="mt-2 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {expanded ? "Show less" : "Read more"}
        </button>
      ) : null}
    </div>
  );
}
