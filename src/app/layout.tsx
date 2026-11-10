import type { Metadata } from "next";
import "./globals.css";

import { AuthStateProvider } from "@/components/auth/auth-state-provider";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ThemeProvider } from "@/components/layout/theme-provider";

export const metadata: Metadata = {
  metadataBase: new URL("https://tvinfo.space"),
  title: {
    default: "tvinfo — the TV series encyclopedia",
    template: "%s · tvinfo",
  },
  description:
    "Every TV series in detail: seasons, episodes, cast, crew and how they all connect.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <AuthStateProvider>
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-100 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
            >
              Skip to content
            </a>
            <SiteHeader />
            <main id="main-content" className="flex-1">
              {children}
            </main>
            <SiteFooter />
          </AuthStateProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
