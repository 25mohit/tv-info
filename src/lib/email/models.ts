export type TransactionalEmailType =
  | "email-verification"
  | "welcome"
  | "password-reset"
  | "security-notice"
  | "admin-otp"
  | "admin-notice";

export type EmailDeliveryStatus =
  | "sending"
  | "sent"
  | "delivered"
  | "delayed"
  | "bounced"
  | "complained"
  | "rejected"
  | "failed";

export interface EmailProviderEvent {
  type: string;
  status: EmailDeliveryStatus;
  occurredAt: Date;
  detail?: string;
}

export interface EmailMessageLog {
  emailId: string;
  provider: "ses";
  providerMessageId?: string;
  type: TransactionalEmailType;
  recipient: string;
  subject: string;
  status: EmailDeliveryStatus;
  source: string;
  region: string;
  events: EmailProviderEvent[];
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  expiresAt: Date;
}
