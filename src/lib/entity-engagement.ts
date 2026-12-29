import type { EngagementSummary, EntityType } from "@/lib/analytics";

type ToggleLikeOptions = {
  entityType: EntityType;
  entityId: string;
  publicId: string;
  fetcher?: typeof fetch;
  onPendingChange: (pending: boolean) => void;
  onSummary: (summary: EngagementSummary) => void;
  onUnauthorized: () => void;
};

/**
 * Runs one Like toggle, always releasing the pending state afterwards.
 *
 * A rejected request or an unparseable response leaves the previous summary
 * untouched (and does not raise), so the button can simply be clicked again.
 * A 401 still goes to the login redirect and other non-2xx responses are
 * still ignored, as before.
 */
export async function toggleLike({
  entityType,
  entityId,
  publicId,
  fetcher = fetch,
  onPendingChange,
  onSummary,
  onUnauthorized,
}: ToggleLikeOptions): Promise<void> {
  onPendingChange(true);
  try {
    const response = await fetcher("/api/engagement", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entityType, entityId, publicId }),
    });
    if (response.status === 401) {
      onUnauthorized();
    } else if (response.ok) {
      onSummary(await response.json() as EngagementSummary);
    }
  } catch {
    // Offline, or a 200 whose body is not JSON: keep the previous liked
    // state; the finally below re-enables the button for another attempt.
  } finally {
    onPendingChange(false);
  }
}
