import "server-only";

import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { admin, twoFactor } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { ObjectId, type Db } from "mongodb";

import { getDb, getMongoClient } from "@/lib/db";
import { isEmailConfigured, sendTransactionalEmail, trySendTransactionalEmail } from "@/lib/email/ses";
import {
  newSignInEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
  welcomeEmail,
  adminOtpEmail,
} from "@/lib/email/templates";

function configuredAdminIds() {
  return (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

async function provisionAdminTwoFactor(db: Db) {
  const ids = configuredAdminIds()
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  if (!ids.length) return;

  const users = await db.collection("user").find(
    { _id: { $in: ids } },
    { projection: { _id: 1, twoFactorEnabled: 1 } },
  ).toArray();
  const newlyProtected = users
    .filter((user) => user.twoFactorEnabled !== true)
    .map((user) => user._id);

  if (users.length) {
    await db.collection("twoFactor").bulkWrite(users.map((user) => ({
      updateOne: {
        filter: { userId: user._id },
        update: {
          $setOnInsert: {
            userId: user._id,
            secret: "email-otp",
            backupCodes: "[]",
            verified: true,
            failedVerificationCount: 0,
          },
        },
        upsert: true,
      },
    })));
    await db.collection("user").updateMany(
      { _id: { $in: users.map((user) => user._id) } },
      { $set: { twoFactorEnabled: true } },
    );
  }

  // Revoke only sessions that existed before 2FA was first provisioned. This
  // forces already signed-in administrators through the new login flow once.
  if (newlyProtected.length) {
    await db.collection("session").deleteMany({ userId: { $in: newlyProtected } });
  }
}

function securityEventDetails(
  request?: Request,
  session?: { ipAddress?: string | null; userAgent?: string | null },
  method?: string,
) {
  const forwardedFor = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    occurredAt: new Date(),
    method,
    ipAddress:
      session?.ipAddress ||
      request?.headers.get("cf-connecting-ip") ||
      request?.headers.get("x-real-ip") ||
      forwardedFor ||
      undefined,
    userAgent: session?.userAgent || request?.headers.get("user-agent") || undefined,
  };
}

async function createAuth() {
  const [db, client] = await Promise.all([getDb(), getMongoClient()]);
  await provisionAdminTwoFactor(db);
  const googleConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
  const emailConfigured = isEmailConfigured();
  const requireEmailVerification = emailConfigured
    && process.env.EMAIL_REQUIRE_VERIFICATION?.trim().toLowerCase() === "true";

  return betterAuth({
    appName: "tvinfo",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(db, { client }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification,
      sendResetPassword: emailConfigured
        ? async ({ user, url }) => {
            await sendTransactionalEmail({
              to: user.email,
              template: passwordResetEmail(user.name, url),
            });
          }
        : undefined,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: emailConfigured
        ? async ({ user }, request) => {
            await trySendTransactionalEmail({
              to: user.email,
              template: passwordChangedEmail(
                user.name,
                securityEventDetails(request),
              ),
            });
          }
        : undefined,
    },
    emailVerification: emailConfigured
      ? {
          sendVerificationEmail: async ({ user, url }) => {
            await sendTransactionalEmail({
              to: user.email,
              template: verificationEmail(user.name, url),
            });
          },
          sendOnSignUp: true,
          sendOnSignIn: requireEmailVerification,
          autoSignInAfterVerification: true,
          expiresIn: 60 * 60,
          afterEmailVerification: async (user) => {
            await trySendTransactionalEmail({
              to: user.email,
              template: welcomeEmail(user.name),
            });
          },
        }
      : undefined,
    socialProviders: googleConfigured
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : undefined,
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/change-password") {
          if (!emailConfigured) return;
          const currentSession = ctx.context.session;
          if (!currentSession) return;
          await ctx.context.runInBackgroundOrAwait(
            trySendTransactionalEmail({
              to: currentSession.user.email,
              template: passwordChangedEmail(
                currentSession.user.name,
                securityEventDetails(
                  ctx.request,
                  currentSession.session,
                ),
              ),
            }),
          );
          return;
        }

        const isEmailSignIn = ctx.path === "/sign-in/email";
        const isOAuthSignIn = ctx.path.startsWith("/callback/");
        if (!isEmailSignIn && !isOAuthSignIn) return;
        const newSession = ctx.context.newSession;
        if (!newSession) return;
        const isAdmin = configuredAdminIds().includes(newSession.user.id);

        // Better Auth's email OTP second factor applies to credential sign-in.
        // Refuse OAuth sessions for administrators so Google cannot bypass it.
        if (isOAuthSignIn && isAdmin) {
          await ctx.context.internalAdapter.deleteSession(newSession.session.token);
          ctx.context.setNewSession(null);
          throw new Error("Administrator accounts must sign in with email and password to complete OTP verification.");
        }

        // An admin credential login is not successful until the 2FA endpoint
        // verifies its OTP, so do not send the normal success notice yet.
        if (!emailConfigured || (isEmailSignIn && isAdmin)) return;
        const provider = isEmailSignIn
          ? "Email and password"
          : `${ctx.path.split("/").at(-1) || "Social provider"} OAuth`;
        await ctx.context.runInBackgroundOrAwait(
          trySendTransactionalEmail({
            to: newSession.user.email,
            template: newSignInEmail(
              newSession.user.name,
              securityEventDetails(
                ctx.request,
                newSession.session,
                provider,
              ),
            ),
          }),
        );
      }),
    },
    plugins: [
      twoFactor({
        issuer: "tvinfo",
        twoFactorCookieMaxAge: 10 * 60,
        accountLockout: {
          enabled: true,
          maxFailedAttempts: 5,
          durationSeconds: 15 * 60,
        },
        totpOptions: { disable: true },
        otpOptions: {
          period: 10,
          digits: 6,
          allowedAttempts: 5,
          storeOTP: "hashed",
          sendOTP: async ({ user, otp }) => {
            await sendTransactionalEmail({
              to: user.email,
              template: adminOtpEmail(user.name, otp),
            });
          },
        },
      }),
      admin({
        adminUserIds: configuredAdminIds(),
      }),
      nextCookies(),
    ],
    experimental: { joins: true },
  });
}

let authPromise: ReturnType<typeof createAuth> | undefined;

export function getAuth(): ReturnType<typeof createAuth> {
  authPromise ??= createAuth().catch((error) => {
    // createAuth connects to MongoDB. Let a later request retry when a
    // temporary database/network failure caused initialization to reject.
    authPromise = undefined;
    throw error;
  });
  return authPromise;
}

export type AuthSession = Awaited<
  ReturnType<Awaited<ReturnType<typeof getAuth>>["api"]["getSession"]>
>;
