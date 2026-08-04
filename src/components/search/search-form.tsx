"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";

export function SearchForm() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const commit = (q: string) => {
    const trimmed = q.trim();
    router.replace(
      trimmed ? `${pathname}?q=${encodeURIComponent(trimmed)}` : pathname,
      { scroll: false },
    );
  };

  useEffect(() => () => clearTimeout(debounce.current), []);

  return (
    <form
      role="search"
      className="relative max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(debounce.current);
        commit(value);
      }}
    >
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        name="q"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          clearTimeout(debounce.current);
          debounce.current = setTimeout(() => commit(e.target.value), 300);
        }}
        placeholder="Search series and people…"
        aria-label="Search series and people"
        autoFocus
        className="h-11 pl-9"
      />
    </form>
  );
}
