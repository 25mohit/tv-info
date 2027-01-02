"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useAuthState } from "@/components/auth/auth-state-provider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, signUp } from "@/lib/auth-client";

interface AuthFormProps {
  mode: "login" | "register";
}

const COPY = {
  login: {
    title: "Welcome back",
    description: "Sign in to sync your watchlist on every device.",
    submit: "Sign in",
    alt: {
      text: "New to tvinfo?",
      label: "Create an account",
      href: "/register",
    },
  },
  register: {
    title: "Create your account",
    description: "Keep your watchlist on every device.",
    submit: "Create account",
    alt: { text: "Already have an account?", label: "Sign in", href: "/login" },
  },
} as const;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

/**
 * UI-only auth form for the frontend phase. Submission is stubbed; the real
 * flow arrives with the backend (Better Auth) without changing this markup.
 */
export function AuthForm({ mode }: AuthFormProps) {
  const {
    finishAuthAttempt,
    markAuthenticated,
    markAwaitingVerification,
    markUnknown,
  } = useAuthState();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const copy = COPY[mode];
  const callbackURL = searchParams.get("callbackUrl") || "/watchlist";

  function handleNetworkError() {
    finishAuthAttempt();
    setError("Could not reach the server. Check your connection and try again.");
    setPending(false);
  }

  async function handleCredentials(formData: FormData) {
    if (mode === "register" && !acceptedTerms) {
      setError("Please accept the Terms and Privacy Policy to continue.");
      return;
    }
    setPending(true);
    setError(null);
    setSuccess(null);
    markUnknown();
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    let result;
    try {
      result =
        mode === "login"
          ? await signIn.email({ email, password })
          : await signUp.email({
              email,
              password,
              name: String(formData.get("name") ?? ""),
              callbackURL,
            });
    } catch {
      handleNetworkError();
      return;
    }

    if (result.error) {
      finishAuthAttempt();
      setError(result.error.message || "Unable to continue. Please try again.");
      setPending(false);
      return;
    }
    if (
      mode === "login" &&
      result.data &&
      "twoFactorRedirect" in result.data &&
      result.data.twoFactorRedirect
    ) {
      // Better Auth removed the provisional password session and its client
      // plugin is navigating to /admin/verify. Do not enter the normal app.
      return;
    }
    if (mode === "register" && !result.data?.token) {
      markAwaitingVerification();
      setSuccess("Account created. Check your inbox to verify your email before signing in.");
      setPending(false);
      return;
    }
    markAuthenticated();
    router.push(callbackURL);
    router.refresh();
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold tracking-tight">
          {copy.title}
        </h1>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={pending || (mode === "register" && !acceptedTerms)}
        onClick={async () => {
          setPending(true);
          setError(null);
          markUnknown();
          try {
            const result = await signIn.social({ provider: "google", callbackURL });
            if (result?.error) {
              finishAuthAttempt();
              setError(
                result.error.message ||
                  "Google sign-in is not configured for this environment.",
              );
              setPending(false);
            }
          } catch {
            handleNetworkError();
          }
        }}
      >
        <GoogleIcon />
        Continue with Google
      </Button>

      <div
        aria-hidden
        className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground"
      >
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void handleCredentials(new FormData(e.currentTarget));
        }}
      >
        {mode === "register" ? (
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              required
              minLength={2}
              placeholder="Your name"
            />
          </div>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              minLength={8}
              placeholder="••••••••"
              className="pr-11"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
        </div>

        {mode === "register" ? (
          <label className="flex cursor-pointer items-start gap-2.5 py-1 text-xs leading-relaxed">
            <input
              type="checkbox"
              name="terms"
              required
              checked={acceptedTerms}
              onChange={(event) => setAcceptedTerms(event.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span className="text-muted-foreground">
              I agree to the{" "}
              <Link
                href="/terms"
                target="_blank"
                className="font-medium text-foreground underline underline-offset-3 hover:text-primary"
              >
                Terms and Conditions
              </Link>{" "}
              and acknowledge the{" "}
              <Link
                href="/privacy"
                target="_blank"
                className="font-medium text-foreground underline underline-offset-3 hover:text-primary"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        {success ? (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            {success}
          </p>
        ) : null}

        <Button
          type="submit"
          className="w-full"
          disabled={pending || (mode === "register" && !acceptedTerms)}
        >
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? "Please wait…" : copy.submit}
        </Button>
      </form>

      {mode === "login" ? (
        <p className="text-sm">
          <Link href="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">
            Forgot your password?
          </Link>
        </p>
      ) : null}

      <p className="text-sm text-muted-foreground">
        {copy.alt.text}{" "}
        <Link
          href={copy.alt.href}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {copy.alt.label}
        </Link>
      </p>
    </div>
  );
}
