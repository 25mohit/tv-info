import Link from "next/link";
import { Tv } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center justify-center gap-4 py-24 text-center">
      <Tv className="size-12 text-muted-foreground/50" aria-hidden />
      <h1 className="font-heading text-3xl font-bold tracking-tight">
        This page has been cancelled
      </h1>
      <p className="max-w-md text-muted-foreground">
        We couldn&apos;t find that page. The series, season, or person may not
        be in the encyclopedia yet.
      </p>
      <div className="flex gap-3 pt-2">
        <Button asChild>
          <Link href="/">Go home</Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link href="/series">Browse series</Link>
        </Button>
      </div>
    </div>
  );
}
