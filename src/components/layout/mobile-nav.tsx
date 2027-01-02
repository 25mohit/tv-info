"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Tv } from "lucide-react";

import { useAuthState } from "@/components/auth/auth-state-provider";
import { MobileAccountActions } from "@/components/auth/mobile-account-actions";
import { useAccountSignOut } from "@/components/auth/use-account-sign-out";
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
  const auth = useAuthState();
  const { signingOut, signOutError, handleSignOut } = useAccountSignOut();

  return (
    <div className="relative md:hidden">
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
            <MobileAccountActions
              auth={auth}
              signingOut={signingOut}
              signOutError={signOutError}
              onNavigate={() => setOpen(false)}
              onSignOut={() => void handleSignOut()}
            />
          </nav>
        </SheetContent>
      </Sheet>
      {!open && signOutError && auth.status === "authenticated" ? (
        <p role="alert" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-destructive/30 bg-popover p-3 text-sm text-destructive shadow-md">
          {signOutError}
        </p>
      ) : null}
    </div>
  );
}
