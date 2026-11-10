"use client";

import { useState } from "react";
import Link from "next/link";
import { LoaderCircle, LogOut, Shield, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuthState } from "@/components/auth/auth-state-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth-client";

export function AccountMenu() {
  const { data: session, isPending, markAnonymous } = useAuthState();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    const result = await signOut();
    if (result.error) {
      setSigningOut(false);
      return;
    }
    markAnonymous();
    // A hard replacement clears the client router cache and all in-memory
    // admin data, while also removing /admin from browser history.
    window.location.replace("/");
  }

  if (isPending) {
    return <div className="hidden h-8 w-16 animate-pulse rounded-md bg-muted sm:block" />;
  }

  if (!session) {
    return (
      <Button size="sm" className="hidden sm:inline-flex" asChild>
        <Link href="/login">Sign in</Link>
      </Button>
    );
  }

  const role = session.user.role;
  const isAdmin = Array.isArray(role)
    ? role.includes("admin")
    : role === "admin";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
          <UserRound className="size-4" aria-hidden />
          <span className="max-w-28 truncate">{session.user.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <span className="block truncate">{session.user.name}</span>
          <span className="block truncate text-xs font-normal text-muted-foreground">
            {session.user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/watchlist">Watchlist</Link>
        </DropdownMenuItem>
        {isAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <Shield className="size-4" aria-hidden />
              Admin
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signingOut} onSelect={() => void handleSignOut()}>
          {signingOut ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
