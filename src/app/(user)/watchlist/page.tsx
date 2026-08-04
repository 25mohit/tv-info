import type { Metadata } from "next";

import { WatchlistView } from "@/components/watchlist/watchlist-view";

export const metadata: Metadata = {
  title: "Watchlist",
  description: "Series you're watching, planning, and have completed.",
  robots: { index: false },
};

export default function WatchlistPage() {
  return (
    <div className="container-page max-w-4xl space-y-8 py-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          Watchlist
        </h1>
        <p className="text-muted-foreground">
          Track what you&apos;re watching. Signed-in accounts sync across devices;
          guest entries remain safely stored on this device.
        </p>
      </header>
      <WatchlistView />
    </div>
  );
}
