"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, MailCheck, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function AdminOtpForm() {
  const initialSendStarted = useRef(false);
  const [code, setCode] = useState("");
  const [codeFocused, setCodeFocused] = useState(false);
  const [sending, setSending] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [secondsUntilResend, setSecondsUntilResend] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const sendCode = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      const result = await authClient.twoFactor.sendOtp();
      if (result.error) {
        setError(result.error.message || "Could not send a verification code. Sign in again.");
        return;
      }
      setSecondsUntilResend(60);
      setMessage("We sent a six-digit code to your administrator email.");
    } catch {
      setError("Could not send a verification code. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }, []);

  useEffect(() => {
    if (initialSendStarted.current) return;
    initialSendStarted.current = true;
    void sendCode();
  }, [sendCode]);

  useEffect(() => {
    if (secondsUntilResend <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsUntilResend((seconds) => Math.max(0, seconds - 1));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [secondsUntilResend]);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVerifying(true);
    setError(null);
    try {
      const result = await authClient.twoFactor.verifyOtp({
        code,
        trustDevice: false,
      });
      if (result.error) {
        setError(result.error.message || "The code could not be verified.");
        return;
      }
      const sessionResult = await authClient.getSession({
        fetchOptions: { cache: "no-store" },
      });
      if (sessionResult.error || !sessionResult.data) {
        setError("The code was accepted, but the authenticated session could not be established. Please sign in again.");
        return;
      }
      setMessage("Identity confirmed. Opening the admin area…");
      window.location.replace("/admin");
    } catch {
      setError("Could not verify the code. Check your connection and try again.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <ShieldCheck className="size-5" aria-hidden />
      </div>
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold tracking-tight">Admin verification</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Your password was accepted, but you are not signed in yet. Enter the
          one-time code sent to your administrator email to finish signing in.
        </p>
      </div>

      <form className="space-y-4" onSubmit={verify}>
        <div className="space-y-2">
          <Label htmlFor="admin-otp">Verification code</Label>
          <div className="group relative grid grid-cols-6 gap-2 sm:gap-2.5">
            <input
              id="admin-otp"
              name="code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              onFocus={() => setCodeFocused(true)}
              onBlur={() => setCodeFocused(false)}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              aria-label="Six-digit administrator verification code"
              aria-invalid={Boolean(error)}
              className="absolute inset-0 z-10 size-full cursor-text opacity-0"
            />
            {Array.from({ length: 6 }, (_, index) => {
              const digit = code[index];
              const active = codeFocused && (index === code.length || (code.length === 6 && index === 5));
              return (
                <span
                  key={index}
                  aria-hidden
                  className={cn(
                    "flex h-12 min-w-0 items-center justify-center rounded-lg border border-input bg-background font-mono text-xl font-semibold text-foreground shadow-xs transition-[border-color,box-shadow,background-color]",
                    digit && "border-primary/50 bg-primary/5",
                    active && "border-ring ring-3 ring-ring/30",
                    error && "border-destructive/60",
                  )}
                >
                  {digit || <span className="size-1.5 rounded-full bg-muted-foreground/35" />}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">Paste the complete code or type one digit at a time.</p>
        </div>

        {message ? (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            {sending ? <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />}
            {message}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={verifying || code.length !== 6}>
          {verifying ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <MailCheck className="size-4" aria-hidden />}
          {verifying ? "Verifying…" : "Verify and continue"}
        </Button>
      </form>

      <Button
        type="button"
        variant="ghost"
        className="w-full"
        disabled={sending || secondsUntilResend > 0}
        onClick={() => void sendCode()}
      >
        {sending
          ? "Sending code…"
          : secondsUntilResend > 0
            ? `Send another code in ${secondsUntilResend}s`
            : "Send another code"}
      </Button>

      <Button type="button" variant="link" className="w-full" onClick={() => window.location.replace("/login")}>
        Cancel and return to sign in
      </Button>
    </div>
  );
}
