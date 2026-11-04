"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient, twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  sessionOptions: {
    // The account menu is mounted in the root layout. A focus refetch would
    // otherwise create another Amplify proxy execution whenever a tab becomes
    // visible, even though auth mutations already broadcast session changes.
    refetchOnWindowFocus: false,
    refetchWhenOffline: false,
  },
  plugins: [
    adminClient(),
    twoFactorClient({ twoFactorPage: "/admin/verify" }),
  ],
});

export const { signIn, signOut, signUp, useSession } = authClient;
