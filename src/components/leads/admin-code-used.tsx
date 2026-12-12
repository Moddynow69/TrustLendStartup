"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useLeadAdminInfo, useSetLeadAdminInfo } from "@/hooks/use-leads";
import { ApiClientError } from "@/lib/api-client";

/** Admin-only "Code used" on the lead page, for information. Never shown to other roles. */
export function AdminCodeUsed({ leadId }: { leadId: string }) {
  const { data, isLoading } = useLeadAdminInfo(leadId, true);
  const save = useSetLeadAdminInfo(leadId);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const code = data?.info.codeUsed ?? null;

  async function submit() {
    try {
      await save.mutateAsync({ codeUsed: value.trim() || null });
      toast.success("Code saved");
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't save the code");
    }
  }

  return (
    <div className="mt-4 rounded-lg border border-dashed border-ink-200 px-3 py-2.5 text-sm">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-400">
        <Lock className="h-3 w-3" /> Admin only
      </p>
      {editing ? (
        <div className="space-y-2">
          <Input
            label="Code used"
            value={value}
            maxLength={100}
            autoFocus
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. the code the case was logged under"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={submit} loading={save.isPending}>
              Save
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-ink-400">Code used</span>
          <span className="flex items-center gap-2">
            <span className="font-medium text-ink-800">{isLoading ? "…" : (code ?? "—")}</span>
            <button
              type="button"
              onClick={() => {
                setValue(code ?? "");
                setEditing(true);
              }}
              className="focus-ring rounded text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              {code ? "Edit" : "Add"}
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
