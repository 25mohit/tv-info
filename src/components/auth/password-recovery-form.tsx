"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function PasswordRecoveryForm({ mode }: { mode: "request" | "reset" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  async function submit(formData: FormData) {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      if (mode === "request") {
        const result = await authClient.requestPasswordReset({
          email: String(formData.get("email") ?? ""),
          redirectTo: "/reset-password",
        });
        if (result.error) setError(result.error.message || "Could not request a password reset.");
        else setSuccess("If an account exists for that address, a reset link has been sent.");
      } else {
        const token = searchParams.get("token") ?? "";
        const password = String(formData.get("password") ?? "");
        const confirmation = String(formData.get("confirmation") ?? "");
        if (!token) setError("This password reset link is missing or invalid.");
        else if (password !== confirmation) setError("The passwords do not match.");
        else {
          const result = await authClient.resetPassword({ newPassword: password, token });
          if (result.error) setError(result.error.message || "This reset link is invalid or expired.");
          else {
            setSuccess("Your password has been updated. Redirecting to sign in…");
            setTimeout(() => router.push("/login"), 1_200);
          }
        }
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return <div className="w-full max-w-sm space-y-6">
    <div className="space-y-1.5">
      <h1 className="font-heading text-2xl font-bold tracking-tight">{mode === "request" ? "Reset your password" : "Choose a new password"}</h1>
      <p className="text-sm text-muted-foreground">{mode === "request" ? "We’ll email you a secure reset link." : "Use at least eight characters."}</p>
    </div>
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(new FormData(event.currentTarget)); }}>
      {mode === "request" ? <div className="space-y-2"><Label htmlFor="recovery-email">Email</Label><Input id="recovery-email" name="email" type="email" autoComplete="email" required /></div> : <>
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <div className="relative">
                <Input
                  id="new-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  name="confirmation"
                  type={showConfirmation ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  aria-label={showConfirmation ? "Hide password confirmation" : "Show password confirmation"}
                  aria-pressed={showConfirmation}
                  onClick={() => setShowConfirmation((visible) => !visible)}
                  className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showConfirmation ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
      </>}
      {error ? <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</p> : null}
      {success ? <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{success}</p> : null}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? <LoaderCircle className="size-4 animate-spin" /> : null}{pending ? "Please wait…" : mode === "request" ? "Send reset link" : "Update password"}</Button>
    </form>
    <Link href="/login" className="text-sm font-medium text-primary underline-offset-4 hover:underline">Back to sign in</Link>
  </div>;
}
