/** Allowance for a user's clock being slightly ahead of the server's. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Formats a date for error messages. These are built on the server (UTC on
 * Vercel), so the time zone is fixed to IST, where the app's users are.
 */
export function formatIst(date: Date): string {
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Checks the date a stage (or FI visit) actually happened, as entered by the
 * user. It can't be in the future, before the lead was created, or before
 * the lead entered its current stage (the timeline must stay in order).
 * Returns an error message, or null if the date is fine.
 */
export function occurredAtProblem(
  occurredAt: Date,
  bounds: { createdAt: string; stageEnteredAt: string | null; now?: Date }
): string | null {
  if (Number.isNaN(occurredAt.getTime())) return "Enter a valid date and time.";
  const now = bounds.now ?? new Date();
  if (occurredAt.getTime() > now.getTime() + CLOCK_SKEW_MS) {
    return "The date can't be in the future.";
  }
  const created = new Date(bounds.createdAt);
  if (occurredAt < created) {
    return `The date can't be before the lead was created (${formatIst(created)}).`;
  }
  if (bounds.stageEnteredAt) {
    const entered = new Date(bounds.stageEnteredAt);
    if (occurredAt < entered) {
      return `The date can't be before the lead reached its current stage (${formatIst(entered)}).`;
    }
  }
  return null;
}
