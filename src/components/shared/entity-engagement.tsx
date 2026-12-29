"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart, LoaderCircle } from "lucide-react";

import { useAuthState } from "@/components/auth/auth-state-provider";
import { Button } from "@/components/ui/button";
import type { EntityType, EngagementSummary } from "@/lib/analytics";
import { toggleLike } from "@/lib/entity-engagement";
import { fetchPublicBackend } from "@/lib/public-backend-client";

const EMPTY: EngagementSummary = { views: 0, likes: 0, liked: false };

export function EntityEngagement({
  entityType,
  entityId,
  publicId,
}: {
  entityType: EntityType;
  entityId: string;
  publicId: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isConfirmedAnonymous, isPending: authPending } = useAuthState();
  const [summary, setSummary] = useState(EMPTY);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (authPending) return;
    let viewerId = localStorage.getItem("tvinfo-viewer-id");
    if (!viewerId) {
      viewerId = crypto.randomUUID();
      localStorage.setItem("tvinfo-viewer-id", viewerId);
    }
    const request = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entityType, entityId, publicId, viewerId, path: pathname }),
    } satisfies RequestInit;
    void (isConfirmedAnonymous
      ? fetchPublicBackend("/api/analytics/view", request)
      : fetch("/api/analytics/view", request)
    ).then(async (response) => {
      if (response.ok) {
        setSummary(await response.json() as EngagementSummary);
        return;
      }
      // Preserve the summary when analytics recording is rejected, without
      // paying for a second request on the normal successful path.
      await fetch(`/api/engagement?type=${entityType}&id=${encodeURIComponent(entityId)}`)
        .then((response) => response.ok ? response.json() : EMPTY)
        .then(setSummary);
    }).catch(() => undefined);
  }, [authPending, entityId, entityType, isConfirmedAnonymous, pathname, publicId]);

  function handleToggleLike() {
    return toggleLike({
      entityType,
      entityId,
      publicId,
      onPendingChange: setPending,
      onSummary: setSummary,
      onUnauthorized: () => router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`),
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Button
        type="button"
        variant={summary.liked ? "default" : "outline"}
        onClick={() => void handleToggleLike()}
        disabled={pending}
        aria-pressed={summary.liked}
      >
        {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Heart className={summary.liked ? "size-4 fill-current" : "size-4"} />}
        {summary.liked ? "Liked" : "Like"}
      </Button>
    </div>
  );
}
