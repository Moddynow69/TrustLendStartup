import type { LeadKind } from "@/types";

/** Marks confirmations (partner-managed Personalized cases) in lists and headers. */
export function LeadKindTag({ kind }: { kind: LeadKind }) {
  if (kind !== "CONFIRMATION") return null;
  return (
    <span className="ml-1.5 inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 align-middle text-[11px] font-medium text-violet-700">
      Confirmation
    </span>
  );
}
