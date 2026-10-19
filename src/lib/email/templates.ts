import type { TransactionalEmailType } from "@/lib/email/models";

export type EmailTemplate = {
  type: TransactionalEmailType;
  subject: string;
  text: string;
  html: string;
};

type EmailAction = { label: string; url: string };
type EmailLayout = {
  preheader: string;
  eyebrow: string;
  title: string;
  body: string;
  action?: EmailAction;
  callout?: { title: string; text: string };
  footerNote?: string;
};

export type SecurityEventDetails = {
  occurredAt?: Date;
  method?: string;
  ipAddress?: string;
  userAgent?: string;
};

const BRAND_SITE = "https://tvinfo.space";
const COLORS = {
  canvas: "#f4f1eb",
  card: "#ffffff",
  ink: "#191820",
  muted: "#6f6b73",
  subtle: "#8d8890",
  border: "#e7e1d8",
  dark: "#17161e",
  amber: "#d99a2b",
} as const;

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
  })[character] ?? character);
}

function safeName(name: string) {
  return escapeHtml(name.trim() || "there");
}

function button(action: EmailAction) {
  const url = escapeHtml(action.url);
  const label = escapeHtml(action.label);
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px">
      <tr>
        <td bgcolor="${COLORS.amber}" style="border-radius:10px;background:${COLORS.amber}">
          <a href="${url}" target="_blank" style="display:inline-block;padding:14px 22px;border:1px solid ${COLORS.amber};border-radius:10px;color:${COLORS.dark};font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;line-height:20px;text-decoration:none">${label}&nbsp;&nbsp;→</a>
        </td>
      </tr>
    </table>`;
}

function fallbackLink(action: EmailAction) {
  const url = escapeHtml(action.url);
  return `
    <div style="margin:0 0 28px;padding:16px 18px;border:1px solid ${COLORS.border};border-radius:10px;background:#faf9f7">
      <p style="margin:0 0 7px;color:${COLORS.muted};font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:.04em;line-height:18px;text-transform:uppercase">Button not working?</p>
      <p style="margin:0;color:${COLORS.subtle};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px">Copy and paste this secure link into your browser:</p>
      <p style="margin:7px 0 0;word-break:break-all"><a href="${url}" target="_blank" style="color:#9a6717;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;text-decoration:underline">${url}</a></p>
    </div>`;
}

function callout(content: NonNullable<EmailLayout["callout"]>) {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px;border-collapse:separate">
      <tr>
        <td width="4" bgcolor="${COLORS.amber}" style="width:4px;border-radius:4px 0 0 4px"></td>
        <td style="padding:14px 16px;border:1px solid ${COLORS.border};border-left:0;border-radius:0 8px 8px 0;background:${COLORS.card}">
          <p style="margin:0 0 3px;color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;line-height:19px">${escapeHtml(content.title)}</p>
          <p style="margin:0;color:${COLORS.muted};font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px">${escapeHtml(content.text)}</p>
        </td>
      </tr>
    </table>`;
}

function layout(input: EmailLayout) {
  const currentYear = new Date().getUTCFullYear();
  const actionMarkup = input.action ? `${button(input.action)}${fallbackLink(input.action)}` : "";
  const calloutMarkup = input.callout ? callout(input.callout) : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="x-apple-disable-message-reformatting">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${escapeHtml(input.title)}</title>
    <style>
      body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
      table,td{mso-table-lspace:0;mso-table-rspace:0}
      img{-ms-interpolation-mode:bicubic;border:0;display:block;height:auto;line-height:100%;outline:none;text-decoration:none}
      table{border-collapse:collapse!important}
      body{height:100%!important;margin:0!important;padding:0!important;width:100%!important}
      a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
      @media screen and (max-width:620px){.email-shell{padding:20px 12px!important}.email-card{border-radius:14px!important}.email-header{padding:24px!important}.email-content{padding:30px 24px 24px!important}.email-title{font-size:28px!important;line-height:34px!important}.email-footer{padding:22px 16px!important}}
    </style>
  </head>
  <body style="margin:0!important;padding:0!important;background:${COLORS.canvas}">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${escapeHtml(input.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.canvas}" style="width:100%;background:${COLORS.canvas}">
      <tr>
        <td class="email-shell" align="center" style="padding:40px 16px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
            <tr>
              <td class="email-card" style="overflow:hidden;border:1px solid ${COLORS.border};border-radius:18px;background:${COLORS.card};box-shadow:0 12px 34px rgba(28,24,18,.08)">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td class="email-header" bgcolor="${COLORS.dark}" style="padding:27px 34px;background:${COLORS.dark}">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding-right:12px">
                            <a href="${BRAND_SITE}" target="_blank" style="text-decoration:none"><img src="${BRAND_SITE}/icon.svg" width="38" height="38" alt="" style="width:38px;height:38px;border-radius:9px"></a>
                          </td>
                          <td>
                            <a href="${BRAND_SITE}" target="_blank" style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:21px;font-weight:800;letter-spacing:-.5px;line-height:26px;text-decoration:none">tvinfo</a>
                            <p style="margin:1px 0 0;color:#aaa6b1;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:.08em;line-height:15px;text-transform:uppercase">Your screen companion</p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td class="email-content" style="padding:38px 38px 32px">
                      <p style="margin:0 0 12px;color:#a36d15;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:800;letter-spacing:.14em;line-height:16px;text-transform:uppercase">${escapeHtml(input.eyebrow)}</p>
                      <h1 class="email-title" style="margin:0 0 20px;color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:32px;font-weight:800;letter-spacing:-.8px;line-height:39px">${escapeHtml(input.title)}</h1>
                      ${input.body}
                      ${actionMarkup}
                      ${calloutMarkup}
                      <p style="margin:0;padding-top:24px;border-top:1px solid ${COLORS.border};color:${COLORS.subtle};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px">${escapeHtml(input.footerNote || "This is an automated transactional email from tvinfo. Please do not reply.")}</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="email-footer" align="center" style="padding:26px 20px">
                <p style="margin:0 0 8px;color:${COLORS.muted};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px">Discover what to watch. Remember what you loved.</p>
                <p style="margin:0;color:${COLORS.subtle};font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:18px">© ${currentYear} tvinfo&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${BRAND_SITE}" target="_blank" style="color:${COLORS.muted};text-decoration:underline">tvinfo.space</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${BRAND_SITE}/privacy" target="_blank" style="color:${COLORS.muted};text-decoration:underline">Privacy</a></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

const paragraphStyle = `margin:0 0 18px;color:${COLORS.muted};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px`;

function normalizedSecurityDetails(details: SecurityEventDetails) {
  const occurredAt = (details.occurredAt ?? new Date()).toISOString().replace("T", " ").replace(".000Z", " UTC");
  const clean = (value: string | undefined, fallback: string, maximum = 180) =>
    (value?.replace(/[\r\n]+/g, " ").trim() || fallback).slice(0, maximum);
  return {
    occurredAt,
    method: clean(details.method, "Not available", 60),
    ipAddress: clean(details.ipAddress, "Not available", 80),
    userAgent: clean(details.userAgent, "Not available"),
  };
}

function securityDetailsTable(details: SecurityEventDetails, includeMethod = false) {
  const normalized = normalizedSecurityDetails(details);
  const rows = [
    ["Time", normalized.occurredAt],
    ...(includeMethod ? [["Method", normalized.method]] : []),
    ["IP address", normalized.ipAddress],
    ["Device", normalized.userAgent],
  ];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 28px;border:1px solid ${COLORS.border};border-radius:10px;background:#faf9f7">${rows.map(([label, value], index) => `<tr><td style="padding:12px 14px;${index ? `border-top:1px solid ${COLORS.border};` : ""}color:${COLORS.muted};font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;line-height:18px;vertical-align:top;width:100px">${escapeHtml(label)}</td><td style="padding:12px 14px;${index ? `border-top:1px solid ${COLORS.border};` : ""}color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;word-break:break-word">${escapeHtml(value)}</td></tr>`).join("")}</table>`;
}

export function verificationEmail(name: string, url: string): EmailTemplate {
  const recipient = safeName(name);
  return {
    type: "email-verification",
    subject: "Confirm your email address | tvinfo",
    text: `Hi ${name.trim() || "there"},\n\nWelcome to tvinfo. Confirm your email address to finish setting up your account:\n${url}\n\nThis secure link expires in 60 minutes. If you did not create a tvinfo account, you can ignore this email.`,
    html: layout({
      preheader: "One quick step to finish setting up your tvinfo account.",
      eyebrow: "Account verification",
      title: "Confirm your email",
      body: `<p style="${paragraphStyle}">Hi ${recipient},</p><p style="${paragraphStyle}">You’re one step away from your tvinfo account. Confirm your email address to securely sync your watchlist, favourites, and ratings across devices.</p>`,
      action: { label: "Confirm email address", url },
      callout: {
        title: "This link expires in 60 minutes",
        text: "If you didn’t create a tvinfo account, no action is needed—you can safely ignore this email.",
      },
      footerNote: "For your security, tvinfo will never ask you to share your password by email.",
    }),
  };
}

export function welcomeEmail(name: string): EmailTemplate {
  const recipient = safeName(name);
  return {
    type: "welcome",
    subject: "You’re all set — welcome to tvinfo",
    text: `Hi ${name.trim() || "there"},\n\nYour email is verified and your tvinfo account is ready. Build your watchlist, discover films and series, and keep everything synced across devices.\n\nOpen tvinfo: ${BRAND_SITE}`,
    html: layout({
      preheader: "Your tvinfo account is verified and ready to explore.",
      eyebrow: "Welcome aboard",
      title: "Your watchlist starts here",
      body: `<p style="${paragraphStyle}">Hi ${recipient},</p><p style="${paragraphStyle}">Your email is verified and your account is ready. Explore films and series, save what catches your eye, and keep your watchlist organised everywhere.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 28px"><tr><td style="padding:14px 0;border-top:1px solid ${COLORS.border};color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700">01&nbsp;&nbsp;Discover your next favourite</td></tr><tr><td style="padding:14px 0;border-top:1px solid ${COLORS.border};color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700">02&nbsp;&nbsp;Build a personal watchlist</td></tr><tr><td style="padding:14px 0;border-top:1px solid ${COLORS.border};border-bottom:1px solid ${COLORS.border};color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700">03&nbsp;&nbsp;Keep it synced across devices</td></tr></table>`,
      action: { label: "Explore tvinfo", url: BRAND_SITE },
      footerNote: "You received this email because your tvinfo account was successfully verified.",
    }),
  };
}

export function passwordResetEmail(name: string, url: string): EmailTemplate {
  const recipient = safeName(name);
  return {
    type: "password-reset",
    subject: "Reset your tvinfo password",
    text: `Hi ${name.trim() || "there"},\n\nWe received a request to reset your tvinfo password. Choose a new password using this secure link:\n${url}\n\nThis link expires in 60 minutes. If you did not request a reset, ignore this email—your password will remain unchanged.`,
    html: layout({
      preheader: "Use this secure link to choose a new tvinfo password.",
      eyebrow: "Security request",
      title: "Reset your password",
      body: `<p style="${paragraphStyle}">Hi ${recipient},</p><p style="${paragraphStyle}">We received a request to reset the password for your tvinfo account. Use the secure button below to choose a new one.</p>`,
      action: { label: "Choose a new password", url },
      callout: {
        title: "This link expires in 60 minutes",
        text: "If you didn’t request a password reset, ignore this email. Your current password will remain unchanged.",
      },
      footerNote: "For your security, never forward this email or share its reset link with anyone.",
    }),
  };
}

export function passwordChangedEmail(
  name: string,
  details: SecurityEventDetails = {},
): EmailTemplate {
  const recipient = safeName(name);
  const normalized = normalizedSecurityDetails(details);
  return {
    type: "security-notice",
    subject: "Your tvinfo password was changed",
    text: `Hi ${name.trim() || "there"},\n\nThe password for your tvinfo account was changed successfully.\n\nTime: ${normalized.occurredAt}\nIP address: ${normalized.ipAddress}\nDevice: ${normalized.userAgent}\n\nIf you made this change, no action is needed. If you did not, reset your password immediately and secure your email account.\n\nReset password: ${BRAND_SITE}/forgot-password`,
    html: layout({
      preheader: "The password for your tvinfo account was changed.",
      eyebrow: "Security notice",
      title: "Your password was changed",
      body: `<p style="${paragraphStyle}">Hi ${recipient},</p><p style="${paragraphStyle}">The password for your tvinfo account was changed successfully. For your records, the available security details are below.</p>${securityDetailsTable(details)}`,
      action: { label: "Secure my account", url: `${BRAND_SITE}/forgot-password` },
      callout: {
        title: "Wasn’t you?",
        text: "Reset your password immediately and secure the email account connected to tvinfo.",
      },
      footerNote: "If you made this change, no further action is needed.",
    }),
  };
}

export function newSignInEmail(
  name: string,
  details: SecurityEventDetails = {},
): EmailTemplate {
  const recipient = safeName(name);
  const normalized = normalizedSecurityDetails(details);
  return {
    type: "security-notice",
    subject: "New sign-in to your tvinfo account",
    text: `Hi ${name.trim() || "there"},\n\nA new sign-in to your tvinfo account was completed.\n\nTime: ${normalized.occurredAt}\nMethod: ${normalized.method}\nIP address: ${normalized.ipAddress}\nDevice: ${normalized.userAgent}\n\nIf this was you, no action is needed. If you do not recognize this activity, reset your password immediately.\n\nReset password: ${BRAND_SITE}/forgot-password`,
    html: layout({
      preheader: "A new sign-in to your tvinfo account was completed.",
      eyebrow: "Account activity",
      title: "New sign-in detected",
      body: `<p style="${paragraphStyle}">Hi ${recipient},</p><p style="${paragraphStyle}">A new sign-in to your tvinfo account was completed. Review the details below to make sure it was you.</p>${securityDetailsTable(details, true)}`,
      action: { label: "Review tvinfo", url: BRAND_SITE },
      callout: {
        title: "Don’t recognise this activity?",
        text: "Reset your password immediately. This will revoke existing sessions created before the reset.",
      },
      footerNote: "If this was you, no further action is needed.",
    }),
  };
}

export function adminOtpEmail(name: string, code: string): EmailTemplate {
  const recipient = safeName(name);
  const safeCode = escapeHtml(code);
  return {
    type: "admin-otp",
    subject: "Your tvinfo admin verification code",
    text: `Hi ${name.trim() || "there"},\n\nUse this verification code to continue to the tvinfo admin area:\n\n${code}\n\nThis code expires in 10 minutes and can only be used for your current sign-in session. If you did not try to access the admin area, change your password immediately.`,
    html: layout({
      preheader: `${code} is your tvinfo admin verification code.`,
      eyebrow: "Admin verification",
      title: "Confirm it’s really you",
      body: `<p style="${paragraphStyle}">Hi ${recipient},</p><p style="${paragraphStyle}">Enter this one-time code to continue to the protected tvinfo admin area.</p><div style="margin:4px 0 28px;padding:22px;border:1px solid ${COLORS.border};border-radius:12px;background:${COLORS.card};color:${COLORS.ink};font-family:Arial,Helvetica,sans-serif;font-size:34px;font-weight:800;letter-spacing:10px;line-height:42px;text-align:center">${safeCode}</div>`,
      callout: {
        title: "Expires in 10 minutes",
        text: "This code works only for your current sign-in session. Never share it with anyone.",
      },
      footerNote: "If you did not try to access the admin area, change your password immediately.",
    }),
  };
}
