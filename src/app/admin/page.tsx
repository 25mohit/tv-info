import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { getSession, isAdminSession } from "@/lib/session";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

async function AdminContent() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?callbackUrl=/admin");
  if (!isAdminSession(session)) redirect("/");

  return (
    <>
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Admin</h1>
        <p className="text-muted-foreground">Manage the tvinfo catalog and data sources.</p>
      </header>
      <AdminDashboard expectedUserId={session.user.id} />
    </>
  );
}

export default function AdminPage() {
  return (
    <div className="container-page space-y-8 py-10">
      <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-muted" />}>
        <AdminContent />
      </Suspense>
    </div>
  );
}
