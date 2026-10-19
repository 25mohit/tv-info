import type { TransactionalEmailType } from "@/lib/email/models";

export type EmailTemplate = {
  type: TransactionalEmailType;
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
  })[character] ?? character);
}

function layout(title: string, body: string, action?: { label: string; url: string }) {
  const button = action
    ? `<p style="margin:28px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;border-radius:8px;background:#111827;color:#ffffff;padding:12px 18px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,sans-serif;color:#18181b"><div style="max-width:560px;margin:0 auto;padding:32px 16px"><div style="border:1px solid #e4e4e7;border-radius:12px;background:#ffffff;padding:28px"><p style="margin:0 0 22px;font-size:20px;font-weight:700">tvinfo</p><h1 style="margin:0 0 16px;font-size:24px">${escapeHtml(title)}</h1>${body}${button}<p style="margin:28px 0 0;color:#71717a;font-size:12px;line-height:1.5">If you did not request this email, you can safely ignore it.</p></div></div></body></html>`;
}

export function verificationEmail(name: string, url: string): EmailTemplate {
  const safeName = escapeHtml(name || "there");
  return {
    type: "email-verification",
    subject: "Verify your tvinfo email address",
    text: `Hi ${name || "there"},\n\nVerify your email address to finish setting up your tvinfo account:\n${url}\n\nThis link expires in one hour.`,
    html: layout(
      "Verify your email address",
      `<p style="line-height:1.6">Hi ${safeName},</p><p style="line-height:1.6">Verify your email address to finish setting up your tvinfo account. This link expires in one hour.</p>`,
      { label: "Verify email", url },
    ),
  };
}

export function welcomeEmail(name: string): EmailTemplate {
  const safeName = escapeHtml(name || "there");
  return {
    type: "welcome",
    subject: "Welcome to tvinfo",
    text: `Hi ${name || "there"},\n\nYour email is verified. Your tvinfo account is ready to use.`,
    html: layout(
      "Welcome to tvinfo",
      `<p style="line-height:1.6">Hi ${safeName},</p><p style="line-height:1.6">Your email is verified. Your account is ready, and your watchlist can now stay synced across devices.</p>`,
    ),
  };
}

export function passwordResetEmail(name: string, url: string): EmailTemplate {
  const safeName = escapeHtml(name || "there");
  return {
    type: "password-reset",
    subject: "Reset your tvinfo password",
    text: `Hi ${name || "there"},\n\nUse this link to reset your tvinfo password:\n${url}\n\nThis link expires in one hour.`,
    html: layout(
      "Reset your password",
      `<p style="line-height:1.6">Hi ${safeName},</p><p style="line-height:1.6">Use the button below to choose a new password. This link expires in one hour.</p>`,
      { label: "Reset password", url },
    ),
  };
}
