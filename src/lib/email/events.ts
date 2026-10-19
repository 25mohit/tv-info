import "server-only";

import type { Db } from "mongodb";

import type {
  EmailDeliveryStatus,
  EmailMessageLog,
  EmailProviderEvent,
} from "@/lib/email/models";

type SesEvent = {
  eventType?: string;
  notificationType?: string;
  mail?: {
    messageId?: string;
    timestamp?: string;
    tags?: Record<string, string[]>;
  };
  delivery?: { timestamp?: string; smtpResponse?: string };
  bounce?: {
    timestamp?: string;
    bounceType?: string;
    bounceSubType?: string;
  };
  complaint?: { timestamp?: string; complaintFeedbackType?: string };
  reject?: { reason?: string };
  deliveryDelay?: { timestamp?: string; delayType?: string };
};

function eventStatus(type: string): EmailDeliveryStatus | null {
  switch (type.toLowerCase().replace(/[\s_-]/g, "")) {
    case "send": return "sent";
    case "delivery": return "delivered";
    case "open": return "delivered";
    case "click": return "delivered";
    case "deliverydelay": return "delayed";
    case "bounce": return "bounced";
    case "complaint": return "complained";
    case "reject": return "rejected";
    case "renderingfailure": return "failed";
    default: return null;
  }
}

function eventDate(event: SesEvent) {
  const raw = event.delivery?.timestamp
    || event.bounce?.timestamp
    || event.complaint?.timestamp
    || event.deliveryDelay?.timestamp
    || event.mail?.timestamp;
  const date = raw ? new Date(raw) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function eventDetail(event: SesEvent, type: string) {
  const normalized = type.toLowerCase().replace(/[\s_-]/g, "");
  if (normalized === "delivery") return event.delivery?.smtpResponse;
  if (normalized === "bounce") return [event.bounce?.bounceType, event.bounce?.bounceSubType].filter(Boolean).join(" / ");
  if (normalized === "complaint") return event.complaint?.complaintFeedbackType;
  if (normalized === "reject") return event.reject?.reason;
  if (normalized === "deliverydelay") return event.deliveryDelay?.delayType;
  if (normalized === "renderingfailure") return "SES could not render the email content.";
  return undefined;
}

export async function recordSesEvent(db: Db, event: SesEvent) {
  const type = event.eventType || event.notificationType || "Unknown";
  const status = eventStatus(type);
  const messageId = event.mail?.messageId;
  if (!status || !messageId) return { recorded: false, reason: "unsupported-event" };

  const emailId = event.mail?.tags?.app_email_id?.[0];
  const occurredAt = eventDate(event);
  const detail = eventDetail(event, type)?.replace(/[\r\n]+/g, " ").slice(0, 500);
  const providerEvent: EmailProviderEvent = { type, status, occurredAt, detail };
  const eventKey = `${messageId}:${type}:${occurredAt.toISOString()}`;
  const filter = {
    ...(emailId ? { emailId } : { providerMessageId: messageId }),
    providerEventKeys: { $ne: eventKey },
  };
  const set: Record<string, unknown> = { status, updatedAt: new Date() };
  if (status === "delivered") set.deliveredAt = occurredAt;
  if (["bounced", "complained", "rejected"].includes(status) && detail) set.error = detail;

  const result = await db.collection<EmailMessageLog & { providerEventKeys?: string[] }>("emailMessages").updateOne(
    filter,
    { $set: set, $push: { events: providerEvent, providerEventKeys: eventKey } },
  );
  return { recorded: result.modifiedCount > 0, reason: result.matchedCount ? undefined : "message-not-found" };
}

export type EmailDashboardQuery = {
  page?: number;
  pageSize?: number;
  days?: number;
  status?: string;
  type?: string;
};

export async function getEmailDashboard(db: Db, query: EmailDashboardQuery = {}) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.max(5, Math.min(query.pageSize ?? 20, 100));
  const days = Math.max(1, Math.min(query.days ?? 30, 180));
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const filter: Record<string, unknown> = { createdAt: { $gte: start } };
  if (query.status && query.status !== "all") filter.status = query.status;
  if (query.type && query.type !== "all") filter.type = query.type;

  const collection = db.collection<EmailMessageLog>("emailMessages");
  const [total, messages, totals, daily] = await Promise.all([
    collection.countDocuments(filter),
    collection.find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
    collection.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: start } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]).toArray(),
    collection.aggregate<{ _id: string; sent: number; delivered: number; failed: number }>([
      { $match: { createdAt: { $gte: start } } },
      { $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        sent: { $sum: 1 },
        delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } },
        failed: { $sum: { $cond: [{ $in: ["$status", ["failed", "bounced", "complained", "rejected"]] }, 1, 0] } },
      } },
      { $sort: { _id: 1 } },
    ]).toArray(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    messages: messages.map((message) => ({
      ...message,
      createdAt: message.createdAt.toISOString(),
      updatedAt: message.updatedAt.toISOString(),
      sentAt: message.sentAt?.toISOString(),
      deliveredAt: message.deliveredAt?.toISOString(),
      expiresAt: message.expiresAt.toISOString(),
      events: message.events.map((event) => ({ ...event, occurredAt: event.occurredAt.toISOString() })),
    })),
    pagination: { page: Math.min(page, totalPages), pageSize, total, totalPages },
    totals: Object.fromEntries(totals.map((row) => [row._id, row.count])),
    daily: daily.map((row) => ({ day: row._id, sent: row.sent, delivered: row.delivered, failed: row.failed })),
  };
}
