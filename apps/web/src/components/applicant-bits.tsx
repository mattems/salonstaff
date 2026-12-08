/**
 * Small pieces of the Applicants page (D-17): how a stage, the checks and what's needed read, and
 * moving applicants along the funnel, one or several at a time, asking whether to tell them.
 */
import {
  NOTIFIED_APPLICATION_STATUSES,
  needsAction,
  nextApplicationStatus,
  SALON_APPLICATION_STATUSES,
  type SalonApplicationStatus,
  VERIFICATION_SCORE_PARTS,
} from "@salonstaff/shared";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@salonstaff/ui/components/alert-dialog";
import { Badge } from "@salonstaff/ui/components/badge";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import { Label } from "@salonstaff/ui/components/label";
import { cn } from "@salonstaff/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { useFeatures } from "@/lib/features";

export type Applicant = Schemas["SalonApplicant"];
/** What a salon sees and sets: never `withdrawn` (D-27). */
export type Status = SalonApplicationStatus;

/** A stage's name as the salon reads it: a submitted application is "New". */
export const stageLabel = (status: string) =>
  status === "submitted"
    ? "New"
    : (SALON_APPLICATION_STATUSES.find((s) => s.value === status)?.label ?? status);

/** The button that moves someone on: "Shortlist", "Interview", "Hire". */
export const NEXT_STEP_LABEL: Partial<Record<Status, string>> = {
  shortlisted: "Shortlist",
  interview: "Interview",
  hired: "Hire",
};

export const statusOf = (applicant: Applicant) => applicant.status as Status;
export const nextStepOf = (applicant: Applicant) => nextApplicationStatus(statusOf(applicant));
export const nameOf = (applicant: Applicant) =>
  applicant.candidate
    ? `${applicant.candidate.firstName} ${applicant.candidate.lastName}`
    : "Deleted account";

export function StageBadge({ status }: { status: string }) {
  return (
    <Badge
      variant={status === "submitted" ? "default" : status === "hired" ? "secondary" : "outline"}
      className={cn(status === "declined" && "text-muted-foreground")}
    >
      {stageLabel(status)}
    </Badge>
  );
}

/** What the applicant is waiting on the salon for, if anything: "New · 2 unread replies". */
export function needsLabel(applicant: Applicant): string | null {
  if (!needsAction({ status: statusOf(applicant), unreadMessages: applicant.unreadMessages })) {
    return null;
  }
  const parts: string[] = [];
  if (applicant.isNew || applicant.status === "submitted") parts.push("New");
  else if (applicant.status === "viewed") parts.push("To decide");
  const n = applicant.unreadMessages;
  if (n > 0) parts.push(`${n} unread ${n === 1 ? "reply" : "replies"}`);
  return parts.join(" · ");
}

const CHECK_LABELS = [
  { key: "identity", short: "ID", long: "ID verified" },
  { key: "rightToWork", short: "WR", long: "Work rights checked" },
  { key: "qualification", short: "QL", long: "Qualification verified" },
] as const;

/** Which checks passed, as small badges: short in lists, spelt out in the panel. */
export function Checks({ applicant, long = false }: { applicant: Applicant; long?: boolean }) {
  const features = useFeatures();
  const score = applicant.verification.score;
  return (
    <div className={cn("flex gap-1", long && "flex-wrap")}>
      <Badge
        variant="outline"
        title={`Verification score out of 100. ${VERIFICATION_SCORE_PARTS}.`}
        className="tabular-nums"
      >
        {long ? `Verification score ${score}/100` : `${score}/100`}
      </Badge>
      {CHECK_LABELS.filter((c) => c.key !== "identity" || features.idCheck).map((check) => {
        const passed = applicant.verification[check.key] === "verified";
        if (long && !passed) return null;
        return (
          <Badge
            key={check.key}
            variant={passed ? "secondary" : "outline"}
            title={`${check.long}${passed ? "" : ": not yet"}`}
            className={cn(!passed && "text-muted-foreground/60")}
          >
            {long ? check.long : check.short}
          </Badge>
        );
      })}
    </div>
  );
}

/** Changes applications' status, telling them or not. Resolves to how many changed. */
export function useMoveApplicants() {
  const router = useRouter();
  return async (applicants: Applicant[], to: Status, tell: boolean) => {
    const results = await Promise.allSettled(
      applicants.map(async (applicant) =>
        unwrap(
          await api.PATCH("/v1/employer/salons/{salonId}/applications/{id}", {
            params: { path: { salonId: applicant.salon.id, id: applicant.id } },
            body: { status: to, notify: tell },
          }),
        ),
      ),
    );
    const failed = results.filter((r) => r.status === "rejected");
    const moved = results.length - failed.length;
    const told = tell && NOTIFIED_APPLICATION_STATUSES.includes(to);
    if (moved > 0) {
      toast.success(
        `${applicants.length === 1 ? nameOf(applicants[0] as Applicant) : `${moved} applicants`} moved to ${stageLabel(to)}${told ? ": they've been told" : ""}`,
      );
    }
    if (failed[0]) toast.error(errorMessage((failed[0] as PromiseRejectedResult).reason));
    void router.invalidate();
    return moved;
  };
}

/** A move waiting for the salon to confirm it: who, and to which stage. */
export interface PendingMove {
  applicants: Applicant[];
  to: Status;
}

/** Asks before moving one or several applicants, and whether to tell them. */
export function MoveDialog({
  pending,
  onClose,
}: {
  pending: PendingMove | null;
  onClose: (moved: boolean) => void;
}) {
  const move = useMoveApplicants();
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const one = pending?.applicants.length === 1 ? pending.applicants[0] : undefined;
  const who = one ? nameOf(one) : `${pending?.applicants.length ?? 0} applicants`;
  const notified = !!pending && NOTIFIED_APPLICATION_STATUSES.includes(pending.to);
  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      const moved = await move(pending.applicants, pending.to, tell);
      onClose(moved > 0);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog
      open={!!pending}
      onOpenChange={(open) => {
        if (!open) onClose(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {pending?.to === "declined"
              ? `Mark ${who} as not progressing?`
              : `Move ${who} to ${pending ? stageLabel(pending.to) : ""}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {notified
              ? `You can tell ${one ? "them" : "each of them"} by email or text, or move ${one ? "them" : "them all"} quietly.`
              : "They aren't told about this stage."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {notified && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="tell-them"
              checked={tell}
              onCheckedChange={(on) => setTell(on === true)}
            />
            <Label htmlFor="tell-them">
              Tell {one?.candidate ? one.candidate.firstName : "them"}
            </Label>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            variant={pending?.to === "declined" ? "destructive" : "default"}
            onClick={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            {pending?.to === "declined" ? "Not progressing" : "Move"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
