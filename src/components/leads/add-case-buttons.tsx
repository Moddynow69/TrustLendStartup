"use client";

import { useState } from "react";
import { Plus, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AddLeadModal } from "@/components/leads/add-lead-modal";
import { useAuth } from "@/hooks/use-auth";
import { canCreateLead } from "@/lib/business/permissions";
import type { LeadKind } from "@/types";

/** "Add lead" and "Add confirmation", for partners (dashboard and leads page). */
export function AddCaseButtons() {
  const { user } = useAuth();
  const [open, setOpen] = useState<LeadKind | null>(null);
  if (!user || !canCreateLead(user.role)) return null;

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen("CONFIRMATION")}>
        <BadgeCheck className="h-4 w-4" />
        Add confirmation
      </Button>
      <Button onClick={() => setOpen("LEAD")}>
        <Plus className="h-4 w-4" />
        Add lead
      </Button>
      {/* Keyed by kind so switching between the two starts a fresh form. */}
      <AddLeadModal key={open ?? "closed"} open={open !== null} kind={open ?? "LEAD"} onClose={() => setOpen(null)} />
    </>
  );
}
