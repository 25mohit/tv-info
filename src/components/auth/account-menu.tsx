"use client";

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
import { useAccountSignOut } from "@/components/auth/use-account-sign-out";

export function AccountMenu() {
  const { data: session, isPending } = useAuthState();
  const { signingOut, signOutError, handleSignOut } = useAccountSignOut();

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
    <div className="relative hidden sm:block">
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
      {signOutError ? (
        <p role="alert" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-destructive/30 bg-popover p-3 text-sm text-destructive shadow-md">
          {signOutError}
        </p>
      ) : null}
    </div>
  );
}
