import "server-only";

import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

import { getDb, isDatabaseConfigured } from "@/lib/db";
import type { EmailMessageLog } from "@/lib/email/models";
import type { EmailTemplate } from "@/lib/email/templates";

const LOG_RETENTION_DAYS = 180;

let client: SESv2Client | undefined;

export function getEmailConfiguration() {
  const from = process.env.EMAIL_FROM?.trim() ?? "";
  const fromName = process.env.EMAIL_FROM_NAME?.trim() || "tvinfo";
  const region = process.env.SES_REGION?.trim() || process.env.AWS_REGION?.trim() || "";
  const configurationSet = process.env.SES_CONFIGURATION_SET?.trim() || undefined;
  return {
    configured: Boolean(from && region),
    from,
    fromName,
    region,
    configurationSet,
  };
}

export function isEmailConfigured() {
  return getEmailConfiguration().configured;
}

function sourceAddress(fromName: string, from: string) {
  const safeName = fromName.replace(/[\r\n"]/g, " ").trim();
  return safeName ? `"${safeName}" <${from}>` : from;
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown SES error";
  return message.replace(/[\r\n]+/g, " ").slice(0, 500);
}

async function createLog(log: EmailMessageLog) {
  if (!isDatabaseConfigured()) return;
  await (await getDb()).collection<EmailMessageLog>("emailMessages").insertOne(log);
}

async function updateLog(emailId: string, update: Record<string, unknown>) {
  if (!isDatabaseConfigured()) return;
  await (await getDb()).collection<EmailMessageLog>("emailMessages").updateOne(
    { emailId },
    { $set: { ...update, updatedAt: new Date() } },
  );
}

export async function sendTransactionalEmail(input: {
  to: string;
  template: EmailTemplate;
}) {
  const config = getEmailConfiguration();
  if (!config.configured) {
    throw new Error("Email delivery is not configured. Set EMAIL_FROM and SES_REGION.");
  }

  const emailId = `email_${crypto.randomUUID()}`;
  const now = new Date();
  const source = sourceAddress(config.fromName, config.from);
  await createLog({
    emailId,
    provider: "ses",
    type: input.template.type,
    recipient: input.to.toLowerCase(),
    subject: input.template.subject,
    status: "sending",
    source,
    region: config.region,
    events: [{ type: "SendAttempt", status: "sending", occurredAt: now }],
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + LOG_RETENTION_DAYS * 24 * 60 * 60 * 1_000),
  });

  try {
    client ??= new SESv2Client({ region: config.region });
    const response = await client.send(new SendEmailCommand({
      FromEmailAddress: source,
      Destination: { ToAddresses: [input.to] },
      Content: {
        Simple: {
          Subject: { Data: input.template.subject, Charset: "UTF-8" },
          Body: {
            Text: { Data: input.template.text, Charset: "UTF-8" },
            Html: { Data: input.template.html, Charset: "UTF-8" },
          },
        },
      },
      ConfigurationSetName: config.configurationSet,
      EmailTags: [
        { Name: "app_email_id", Value: emailId },
        { Name: "email_type", Value: input.template.type },
      ],
    }));
    const sentAt = new Date();
    await updateLog(emailId, {
      providerMessageId: response.MessageId,
      status: "sent",
      sentAt,
      events: [
        { type: "SendAttempt", status: "sending", occurredAt: now },
        { type: "Send", status: "sent", occurredAt: sentAt },
      ],
    });
    return { emailId, messageId: response.MessageId };
  } catch (error) {
    const failedAt = new Date();
    await updateLog(emailId, {
      status: "failed",
      error: safeError(error),
      events: [
        { type: "SendAttempt", status: "sending", occurredAt: now },
        { type: "SendFailure", status: "failed", occurredAt: failedAt, detail: safeError(error) },
      ],
    });
    throw error;
  }
}

export async function trySendTransactionalEmail(input: {
  to: string;
  template: EmailTemplate;
}) {
  try {
    return await sendTransactionalEmail(input);
  } catch (error) {
    console.error("Transactional email failed", safeError(error));
    return null;
  }
}
