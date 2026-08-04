import { cn } from "@/lib/utils";

interface RailProps {
  children: React.ReactNode;
  /** Tailwind width class applied to each item wrapper. */
  itemClassName?: string;
  className?: string;
  label?: string;
}

/**
 * Horizontal snap-scrolling row. Children are wrapped in fixed-width,
 * non-shrinking items so posters keep their aspect ratio.
 */
export function Rail({
  children,
  itemClassName = "w-36 sm:w-44",
  className,
  label,
}: RailProps) {
  return (
    <div
      className={cn(
        "flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 scrollbar-none",
        className,
      )}
      role="list"
      aria-label={label}
    >
      {Array.isArray(children)
        ? children.map((child, i) => (
            <div
              key={i}
              role="listitem"
              className={cn("shrink-0 snap-start", itemClassName)}
            >
              {child}
            </div>
          ))
        : children}
    </div>
  );
}
