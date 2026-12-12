"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAddLeadRemark } from "@/hooks/use-leads";
import { ApiClientError } from "@/lib/api-client";
import type { LeadRemark } from "@/types";

/**
 * Admin-only remarks under one timeline section. Collapsed to a small link
 * until there are remarks or the admin opens it.
 */
export function SectionRemarks({
  leadId,
  section,
  remarks,
}: {
  leadId: string;
  section: string;
  remarks: LeadRemark[];
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const add = useAddLeadRemark(leadId);

  async function submit() {
    const value = text.trim();
    if (!value) return;
    try {
      await add.mutateAsync({ section, text: value });
      setText("");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't save the remark");
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {remarks.map((r) => (
        <div key={r.id} className="rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-xs">
          <p className="whitespace-pre-wrap text-ink-700">{r.text}</p>
          <p className="mt-1 text-ink-400">
            {r.createdByName || "Admin"} · {format(new Date(r.createdAt), "d MMM yyyy, h:mm a")}
          </p>
        </div>
      ))}
      {open ? (
        <div className="space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={1000}
            autoFocus
            placeholder="Remark (visible to Admins only)"
            className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2 text-sm placeholder:text-ink-300"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={submit} loading={add.isPending} disabled={!text.trim()}>
              Save remark
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setText("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="focus-ring inline-flex items-center gap-1 rounded text-xs font-medium text-ink-400 hover:text-brand-600"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Add remark
        </button>
      )}
    </div>
  );
}
