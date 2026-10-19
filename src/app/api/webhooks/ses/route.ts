import { timingSafeEqual } from "node:crypto";

import { getDb } from "@/lib/db";
import { recordSesEvent } from "@/lib/email/events";

type SnsEnvelope = {
  Type?: string;
  Message?: string;
  SubscribeURL?: string;
};

function authorized(request: Request) {
  const expected = process.env.SES_EVENT_WEBHOOK_SECRET?.trim();
  const actual = new URL(request.url).searchParams.get("token") ?? "";
  if (!expected || expected.length < 24 || actual.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}

function validSubscriptionUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && (url.hostname === "sns.amazonaws.com" || /^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname));
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let envelope: SnsEnvelope;
  try {
    envelope = await request.json() as SnsEnvelope;
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (envelope.Type === "SubscriptionConfirmation") {
    if (!envelope.SubscribeURL || !validSubscriptionUrl(envelope.SubscribeURL)) {
      return Response.json({ error: "Invalid subscription URL." }, { status: 400 });
    }
    const confirmation = await fetch(envelope.SubscribeURL, { signal: AbortSignal.timeout(10_000) });
    if (!confirmation.ok) return Response.json({ error: "Subscription confirmation failed." }, { status: 502 });
    return Response.json({ confirmed: true });
  }

  if (envelope.Type !== "Notification" || !envelope.Message) {
    return Response.json({ ignored: true });
  }

  try {
    const event = JSON.parse(envelope.Message) as Record<string, unknown>;
    return Response.json(await recordSesEvent(await getDb(), event));
  } catch {
    return Response.json({ error: "Invalid SES event." }, { status: 400 });
  }
}
