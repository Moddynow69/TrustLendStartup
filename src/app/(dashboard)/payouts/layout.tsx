"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { canAccessPayouts } from "@/lib/business/permissions";

/** Operations manage leads only; the payout pages aren't available to them. */
export default function PayoutsLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user && !canAccessPayouts(user.role)) {
    return (
      <div className="rounded-xl border border-dashed border-ink-200 bg-white p-10 text-center">
        <p className="text-sm text-ink-600">Payouts aren&apos;t available for the Operations role.</p>
        <Link href="/leads" className="focus-ring mt-3 inline-block text-sm font-medium text-brand-600 hover:text-brand-700">
          Go to leads
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}
