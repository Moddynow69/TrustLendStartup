"use client";

import { format } from "date-fns";
import { Input } from "@/components/ui/form";

/** <input type="datetime-local"> works in the browser's local time, minute precision. */
export const toLocalInput = (date: Date) => format(date, "yyyy-MM-dd'T'HH:mm");

/** The ISO timestamp for a datetime-local value, or null if it isn't a valid date. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Problem with a datetime-local value, mirroring the server's checks
 * (occurredAtProblem) so the form can say what's wrong before submitting.
 */
export function occurredAtInputProblem(value: string, earliest: string | null): string | null {
  const iso = localInputToIso(value);
  if (!iso) return "Enter a valid date and time.";
  const d = new Date(iso);
  if (d.getTime() > Date.now() + 5 * 60 * 1000) return "The date can't be in the future.";
  if (earliest && d < new Date(earliest)) {
    return `The date can't be before ${format(new Date(earliest), "d MMM yyyy, h:mm a")}.`;
  }
  return null;
}

/**
 * "When did this happen?" for a stage move or FI visit. Starts at now; the
 * user can set an earlier date if they're recording it after the fact.
 * `earliest` is when the lead reached its current stage (or was created).
 */
export function OccurredAtField({
  value,
  onChange,
  earliest,
  label = "When did this happen?",
}: {
  value: string;
  onChange: (value: string) => void;
  earliest: string | null;
  label?: string;
}) {
  const problem = value ? occurredAtInputProblem(value, earliest) : null;
  return (
    <Input
      label={label}
      type="datetime-local"
      value={value}
      min={earliest ? toLocalInput(new Date(earliest)) : undefined}
      max={toLocalInput(new Date())}
      onChange={(e) => onChange(e.target.value)}
      hint={problem ? undefined : "Defaults to now. Change it if you're recording this later."}
      error={problem ?? undefined}
    />
  );
}
