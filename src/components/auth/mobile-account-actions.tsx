import * as React from "react";
import Link from "next/link";
import { LoaderCircle, LogOut, Shield } from "lucide-react";

import type { useAuthState } from "@/components/auth/auth-state-provider";
import { Button } from "@/components/ui/button";

type MobileAccountState = {
  status: ReturnType<typeof useAuthState>["status"];
  data: { user: { role?: string | string[] | null } } | null;
};

type MobileAccountActionsProps = {
  auth: MobileAccountState;
  signingOut: boolean;
  onNavigate: () => void;
  onSignOut: () => void;
};

export function MobileAccountActions({ auth, signingOut, onNavigate, onSignOut }: MobileAccountActionsProps) {
  if (auth.status === "anonymous") {
    return (
      <Button className="mt-4" asChild onClick={onNavigate}>
        <Link href="/login">Sign in</Link>
      </Button>
    );
  }

  if (auth.status !== "authenticated" || !auth.data) return null;

  const role = auth.data.user.role;
  const isAdmin = Array.isArray(role) ? role.includes("admin") : role === "admin";

  return (
    <>
      {isAdmin ? (
        <Button variant="ghost" className="justify-start text-base" asChild onClick={onNavigate}>
          <Link href="/admin"><Shield className="size-4" aria-hidden />Admin</Link>
        </Button>
      ) : null}
      <Button className="mt-4" disabled={signingOut} onClick={onSignOut}>
        {signingOut ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogOut className="size-4" aria-hidden />}
        {signingOut ? "Signing out…" : "Sign out"}
      </Button>
    </>
  );
}
