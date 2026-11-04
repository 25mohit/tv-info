"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { EntityType, EngagementSummary } from "@/lib/analytics";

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
  const [summary, setSummary] = useState(EMPTY);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let viewerId = localStorage.getItem("tvinfo-viewer-id");
    if (!viewerId) {
      viewerId = crypto.randomUUID();
      localStorage.setItem("tvinfo-viewer-id", viewerId);
    }
    void fetch("/api/analytics/view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entityType, entityId, publicId, viewerId, path: pathname }),
    }).then(async (response) => {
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
  }, [entityId, entityType, pathname, publicId]);

  async function toggleLike() {
    setPending(true);
    const response = await fetch("/api/engagement", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entityType, entityId, publicId }),
    });
    if (response.status === 401) {
      router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
    } else if (response.ok) {
      setSummary(await response.json());
    }
    setPending(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Button
        type="button"
        variant={summary.liked ? "default" : "outline"}
        onClick={() => void toggleLike()}
        disabled={pending}
        aria-pressed={summary.liked}
      >
        {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Heart className={summary.liked ? "size-4 fill-current" : "size-4"} />}
        {summary.liked ? "Liked" : "Like"}
      </Button>
    </div>
  );
}
