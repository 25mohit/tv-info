"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Tv } from "lucide-react";

import { NAV_LINKS } from "@/components/layout/nav-links";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-72">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 font-heading">
            <Tv className="size-5 text-primary" aria-hidden />
            tv<span className="text-primary">info</span>
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="Mobile" className="flex flex-col gap-1 px-4">
          {NAV_LINKS.map((link) => (
            <Button
              key={link.href}
              variant="ghost"
              className="justify-start text-base"
              asChild
              onClick={() => setOpen(false)}
            >
              <Link href={link.href}>{link.label}</Link>
            </Button>
          ))}
          <Button
            variant="ghost"
            className="justify-start text-base"
            asChild
            onClick={() => setOpen(false)}
          >
            <Link href="/watchlist">Watchlist</Link>
          </Button>
          <Button className="mt-4" asChild onClick={() => setOpen(false)}>
            <Link href="/login">Sign in</Link>
          </Button>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
