import Link from "next/link";

export function LegalPage({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  return (
    <article className="container-page max-w-4xl py-10 sm:py-14">
      <header className="border-b pb-8">
        <p className="text-sm font-medium text-primary">tvinfo.space</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">{summary}</p>
        <p className="mt-4 text-xs text-muted-foreground">
          Effective August 4, 2026 · Last updated August 4, 2026
        </p>
      </header>
      <div className="legal-content mt-8 space-y-8 text-sm leading-7 text-foreground/90">
        {children}
      </div>
      <footer className="mt-10 flex flex-wrap gap-4 border-t pt-6 text-sm">
        <Link href="/terms" className="text-primary hover:underline">
          Terms and Conditions
        </Link>
        <Link href="/privacy" className="text-primary hover:underline">
          Privacy Policy
        </Link>
        <Link href="/" className="text-muted-foreground hover:text-foreground">
          Return home
        </Link>
      </footer>
    </article>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
