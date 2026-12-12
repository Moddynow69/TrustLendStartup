"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { LenderCombobox } from "@/components/ui/lender-combobox";
import { useSetLeadBank } from "@/hooks/use-leads";
import { ApiClientError } from "@/lib/api-client";
import type { Lead } from "@/types";

/** Admin/Operations: choose or change the lead's bank / NBFC / ARC. */
export function SetBankModal({ lead, open, onClose }: { lead: Lead; open: boolean; onClose: () => void }) {
  const [bank, setBank] = useState(lead.bank ?? "");
  const mutation = useSetLeadBank(lead.id);

  function close() {
    setBank(lead.bank ?? "");
    onClose();
  }

  async function save() {
    try {
      await mutation.mutateAsync(bank);
      toast.success(lead.bank ? "Bank changed" : "Bank set");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't save the bank");
    }
  }

  return (
    <Modal open={open} onClose={close} title={lead.bank ? "Change bank" : "Set bank"}>
      <LenderCombobox value={bank} onChange={setBank} />
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button onClick={save} loading={mutation.isPending} disabled={!bank.trim() || bank === lead.bank}>
          Save
        </Button>
      </div>
    </Modal>
  );
}
