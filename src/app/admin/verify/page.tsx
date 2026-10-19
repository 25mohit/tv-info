import type { Metadata } from "next";

import { AdminOtpForm } from "@/components/admin/admin-otp-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = {
  title: "Verify admin access",
  robots: { index: false },
};

export default function AdminVerificationPage() {
  return (
    <AuthShell>
      <AdminOtpForm />
    </AuthShell>
  );
}
