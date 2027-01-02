import type { EngagementSummary } from "./analytics";

type EngagementResponse = Pick<Response, "status" | "ok" | "json">;

export function createEngagementUpdates(setSummary: (summary: EngagementSummary) => void) {
  let revision = 0;
  return {
    beginView() {
      const started = ++revision;
      return (summary: EngagementSummary) => {
        if (started === revision) setSummary(summary);
      };
    },
    applyToggle(summary: EngagementSummary) {
      // Only a successful toggle supersedes a pending view or its fallback.
      revision++;
      setSummary(summary);
    },
  };
}

export type ToggleLikeResult =
  | { outcome: "unauthorized" }
  | { outcome: "updated"; summary: EngagementSummary }
  | { outcome: "unchanged" };

/**
 * Runs one Like toggle request and reports what the caller should do next.
 * Network failures and invalid JSON resolve to "unchanged" instead of
 * rejecting, so the previous summary is kept and the user can retry.
 */
export async function requestToggleLike(
  sendRequest: () => Promise<EngagementResponse>,
): Promise<ToggleLikeResult> {
  try {
    const response = await sendRequest();
    if (response.status === 401) {
      return { outcome: "unauthorized" };
    }
    if (!response.ok) {
      return { outcome: "unchanged" };
    }
    return {
      outcome: "updated",
      summary: (await response.json()) as EngagementSummary,
    };
  } catch {
    return { outcome: "unchanged" };
  }
}
