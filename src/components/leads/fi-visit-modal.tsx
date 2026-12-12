"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { OccurredAtField, localInputToIso, occurredAtInputProblem, toLocalInput } from "@/components/leads/occurred-at-field";
import { useRecordFiVisit } from "@/hooks/use-leads";
import { FI_VISIT_LABELS } from "@/lib/business/status-flow";
import { ApiClientError } from "@/lib/api-client";
import type { FiVisit, Lead } from "@/types";

/** Records one of an unsecured lead's FI field visits. */
export function FiVisitModal({
  lead,
  visit,
  onClose,
}: {
  lead: Lead;
  visit: FiVisit | null;
  onClose: () => void;
}) {
  const [when, setWhen] = useState("");
  const [whenTouched, setWhenTouched] = useState(false);
  const [note, setNote] = useState("");
  const mutation = useRecordFiVisit(lead.id);

  useEffect(() => {
    if (visit) {
      setWhen(toLocalInput(new Date()));
      setWhenTouched(false);
      setNote("");
    }
  }, [visit]);

  if (!visit) return null;
  const label = FI_VISIT_LABELS[visit];
  const earliest = lead.stageEnteredAt ?? lead.createdAt;
  const whenProblem = whenTouched ? occurredAtInputProblem(when, earliest) : null;

  async function submit() {
    if (!visit || whenProblem) return;
    try {
      await mutation.mutateAsync({
        visit,
        occurredAt: whenTouched ? localInputToIso(when) ?? undefined : undefined,
        note: note.trim() || undefined,
      });
      toast.success(`${label} recorded`);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't record the visit");
    }
  }

  return (
    <Modal open onClose={onClose} title={`Record ${label.toLowerCase()}`}>
      <div className="space-y-3">
        <OccurredAtField
          label="When was the visit?"
          value={when}
          onChange={(v) => {
            setWhen(v);
            setWhenTouched(true);
          }}
          earliest={earliest}
        />
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional), e.g. who visited and the outcome"
          rows={3}
          maxLength={1000}
          className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2 text-sm placeholder:text-ink-300"
        />
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} loading={mutation.isPending} disabled={!!whenProblem}>
          Record visit
        </Button>
      </div>
    </Modal>
  );
}
