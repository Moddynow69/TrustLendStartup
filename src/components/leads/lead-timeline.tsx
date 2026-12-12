import type { ReactNode } from "react";
import { clsx } from "clsx";
import { Check, X, Clock, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import {
  currentStage,
  FI_VISIT_LABELS,
  FI_VISITS,
  fiVisitLogStatus,
  furthestStageReached,
  getFlow,
  STATUS_LABELS,
} from "@/lib/business/status-flow";
import type { FiVisit, Lead, LeadLog } from "@/types";

interface LeadTimelineProps {
  lead: Pick<
    Lead,
    "caseType" | "status" | "verificationStatus" | "rejectionReason" | "createdAt" | "fiVisits"
  >;
  logs: LeadLog[];
  /** Extra content under a section (Admin remarks), keyed by section. */
  renderSectionExtra?: (section: string) => ReactNode;
  /** Shown while the lead is at FI, for users who may record the visits. */
  onRecordVisit?: (visit: FiVisit) => void;
}

type RowState = "done" | "current" | "upcoming" | "warning" | "failed";

const fmt = (iso: string) => format(new Date(iso), "d MMM yyyy, h:mm a");

/** "When it happened", plus when it was recorded if that was noticeably later. */
function When({ log, fallback }: { log?: LeadLog; fallback?: string }) {
  if (!log) return fallback ? <p className="text-xs text-ink-400">{fmt(fallback)}</p> : null;
  const recordedLater = new Date(log.timestamp).getTime() - new Date(log.occurredAt).getTime() > 60_000;
  return (
    <p className="text-xs text-ink-400">
      {fmt(log.occurredAt)}
      {recordedLater && <span className="text-ink-300"> · recorded {fmt(log.timestamp)}</span>}
    </p>
  );
}

function Row({
  state,
  title,
  isLast,
  lineDone,
  children,
}: {
  state: RowState;
  title: ReactNode;
  isLast: boolean;
  lineDone: boolean;
  children?: ReactNode;
}) {
  const icon = {
    done: <Check className="h-4 w-4" />,
    current: <Clock className="h-4 w-4" />,
    upcoming: <Clock className="h-4 w-4" />,
    warning: <AlertCircle className="h-4 w-4" />,
    failed: <X className="h-4 w-4" />,
  }[state];
  return (
    <li className="relative flex gap-4 pb-7 last:pb-0">
      {!isLast && (
        <span
          className={clsx("absolute left-[15px] top-8 h-full w-px", lineDone ? "bg-status-green" : "bg-ink-100")}
          aria-hidden
        />
      )}
      <span
        className={clsx(
          "z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2",
          state === "done" && "border-status-green bg-status-green text-white",
          state === "current" && "border-brand-500 bg-white text-brand-600",
          state === "upcoming" && "border-ink-200 bg-white text-ink-300",
          state === "warning" && "border-status-yellow bg-white text-status-yellow",
          state === "failed" && "border-status-red bg-status-red text-white"
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <p
          className={clsx(
            "text-sm font-medium",
            state === "upcoming" ? "text-ink-400" : state === "failed" ? "text-status-red" : "text-ink-900"
          )}
        >
          {title}
        </p>
        {children}
      </div>
    </li>
  );
}

/**
 * The lead's full history (requirements: dates/times in the flow): when it
 * was submitted, its verification, then each stage of its case type's flow
 * with the date it happened. Unsecured leads' FI stage lists its two field
 * visits. A rejected lead shows the stages it reached, then where and why
 * it was rejected. Timeline entries from the previous stage flows are
 * shown under the stage they map to.
 */
export function LeadTimeline({ lead, logs, renderSectionExtra, onRecordVisit }: LeadTimelineProps) {
  const flow = getFlow(lead.caseType);
  const isRejected = lead.status === "REJECTED";
  const stageNow = currentStage(lead.status);
  const currentIdx = isRejected
    ? furthestStageReached(lead.caseType, logs.map((l) => l.status))
    : flow.indexOf(stageNow);
  const stages = isRejected ? flow.slice(0, currentIdx + 1) : flow;

  // First entry for each stage (old stage names mapped to the new ones).
  const logByStage = new Map<string, LeadLog>();
  for (const log of logs) {
    const key = currentStage(log.status);
    if (!logByStage.has(key)) logByStage.set(key, log);
  }
  const verificationLogs = logs.filter((l) => l.status.startsWith("VERIFICATION_"));
  const latestVerification = verificationLogs[verificationLogs.length - 1];
  const greenLog = verificationLogs.find((l) => l.status === "VERIFICATION_GREEN");
  // The first stage has no entry of its own: the lead enters it when verified Green.
  const stageLog = (stage: string, idx: number) => logByStage.get(stage) ?? (idx === 0 ? greenLog : undefined);
  const extra = (section: string) => renderSectionExtra?.(section);

  const verificationState: RowState =
    lead.verificationStatus === "GREEN"
      ? "done"
      : lead.verificationStatus === "RED"
      ? "failed"
      : lead.verificationStatus === "YELLOW"
      ? "warning"
      : "current";
  const verificationTitles: Record<string, string> = {
    GREEN: "Verified: Green (ready)",
    YELLOW: "Verification: Yellow (documents pending)",
    RED: "Verification: Red (not doable)",
  };
  const verificationTitle = verificationTitles[lead.verificationStatus ?? ""] ?? "Awaiting verification";

  return (
    <div>
      <div className="mb-4 text-xs font-medium uppercase tracking-wide text-ink-400">
        {lead.caseType === "SECURED" ? "Secured" : "Unsecured"} flow
      </div>

      <ol className="relative">
        <Row state="done" title={STATUS_LABELS.LEAD_SUBMITTED} isLast={false} lineDone={!!lead.verificationStatus}>
          <When fallback={lead.createdAt} />
          {extra("LEAD_SUBMITTED")}
        </Row>

        <Row
          state={verificationState}
          title={verificationTitle}
          isLast={stages.length === 0 && !isRejected}
          lineDone={lead.verificationStatus === "GREEN"}
        >
          <When log={lead.verificationStatus === "GREEN" ? greenLog : latestVerification} />
          {extra("VERIFICATION")}
        </Row>

        {stages.map((stage, idx) => {
          const done = idx < currentIdx || (idx === currentIdx && (stage === "DISBURSED" || isRejected));
          const isCurrent = !isRejected && idx === currentIdx && stage !== "DISBURSED";
          const state: RowState = done ? "done" : isCurrent ? "current" : "upcoming";
          const log = idx <= currentIdx ? stageLog(stage, idx) : undefined;
          const isLast = idx === stages.length - 1 && !isRejected;

          return (
            <Row key={stage} state={state} title={STATUS_LABELS[stage] ?? stage} isLast={isLast} lineDone={idx < currentIdx}>
              <When log={log} />
              {stage === "FI" && idx <= currentIdx && (
                <ul className="mt-2 space-y-1.5">
                  {FI_VISITS.map((visit) => {
                    const doneAt = lead.fiVisits[visit];
                    const visitLog = logs.find((l) => l.status === fiVisitLogStatus(visit));
                    return (
                      <li key={visit} className="flex flex-wrap items-center gap-x-2 text-xs">
                        {doneAt ? (
                          <Check className="h-3.5 w-3.5 text-status-green" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 text-ink-300" />
                        )}
                        <span className={doneAt ? "text-ink-700" : "text-ink-400"}>{FI_VISIT_LABELS[visit]}</span>
                        {doneAt ? (
                          <span className="text-ink-400">{fmt(visitLog?.occurredAt ?? doneAt)}</span>
                        ) : isCurrent && onRecordVisit ? (
                          <button
                            type="button"
                            onClick={() => onRecordVisit(visit)}
                            className="focus-ring rounded font-medium text-brand-600 hover:text-brand-700"
                          >
                            Record visit
                          </button>
                        ) : (
                          <span className="text-ink-300">Not recorded</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {extra(stage)}
            </Row>
          );
        })}

        {isRejected && (
          <Row state="failed" title={currentIdx >= 0 ? `Rejected at ${STATUS_LABELS[flow[currentIdx]]}` : "Rejected"} isLast lineDone={false}>
            <When log={logByStage.get("REJECTED")} />
            {lead.rejectionReason && <p className="text-xs text-ink-500">{lead.rejectionReason}</p>}
            {extra("REJECTED")}
          </Row>
        )}
      </ol>
    </div>
  );
}
