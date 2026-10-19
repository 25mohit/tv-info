import "server-only";

import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";

import { getDb, getMongoClient } from "@/lib/db";
import { isEmailConfigured, sendTransactionalEmail, trySendTransactionalEmail } from "@/lib/email/ses";
import { passwordResetEmail, verificationEmail, welcomeEmail } from "@/lib/email/templates";

async function createAuth() {
  const [db, client] = await Promise.all([getDb(), getMongoClient()]);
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
    plugins: [
      admin({
        adminUserIds: (process.env.ADMIN_USER_IDS ?? "")
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean),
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
