/**
 * Small pieces of the Applicants page (D-17): how a stage, the checks and what's needed read, and
 * moving applicants along the funnel, one or several at a time, asking first (D-51).
 */
import {
  fillQuickReply,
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
import { Button } from "@salonstaff/ui/components/button";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import { Label } from "@salonstaff/ui/components/label";
import { Textarea } from "@salonstaff/ui/components/textarea";
import { cn } from "@salonstaff/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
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
export const nameOf = (applicant: Pick<Movable, "candidate">) =>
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
export function Checks({
  applicant,
  long = false,
}: {
  applicant: Pick<Applicant, "verification">;
  long?: boolean;
}) {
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

/**
 * What moving an application needs: a salon's applicant, or one put together where only the
 * application is at hand (a conversation, an application's page).
 */
export interface Movable {
  id: string;
  status: string;
  salon: { id: string; name?: string };
  job?: { title: string };
  candidate: { firstName: string; lastName: string } | null;
}

/** How a move goes (D-51): tell them or not, a message with it, and closing the conversation. */
export interface MoveOptions {
  tell: boolean;
  /** Sent to each, with `{firstName}` (and `{job}`, `{salon}`) filled in. Only when telling them. */
  message: string;
  close: boolean;
}

/** Changes applications' status. Resolves to how many changed. */
export function useMoveApplicants() {
  const router = useRouter();
  return async (applicants: Movable[], to: Status, options: MoveOptions) => {
    const results = await Promise.allSettled(
      applicants.map(async (applicant) => {
        const message = options.tell
          ? fillQuickReply(options.message, {
              firstName: applicant.candidate?.firstName ?? "",
              job: applicant.job?.title ?? "",
              salon: applicant.salon.name ?? "",
            }).trim()
          : "";
        return unwrap(
          await api.PATCH("/v1/employer/salons/{salonId}/applications/{id}", {
            params: { path: { salonId: applicant.salon.id, id: applicant.id } },
            body: {
              status: to,
              notify: options.tell,
              ...(message ? { message } : {}),
              ...(options.close ? { closeConversation: true } : {}),
            },
          }),
        );
      }),
    );
    const failed = results.filter((r) => r.status === "rejected");
    const moved = results.length - failed.length;
    if (moved > 0) {
      toast.success(
        `${applicants.length === 1 ? nameOf(applicants[0] as Movable) : `${moved} applicants`} moved to ${stageLabel(to)}${options.tell ? ": they've been told" : ""}`,
      );
    }
    if (failed[0]) toast.error(errorMessage((failed[0] as PromiseRejectedResult).reason));
    void router.invalidate();
    return moved;
  };
}

/** A move waiting for the salon to confirm it: who, and to which stage. */
export interface PendingMove {
  applicants: Movable[];
  to: Status;
}

/**
 * Asks before moving one or several applicants (D-51): from where to where, whether to tell them
 * (with a message if so), and whether to close the conversation.
 */
export function MoveDialog({
  pending,
  onClose,
}: {
  pending: PendingMove | null;
  onClose: (moved: boolean) => void;
}) {
  return (
    <AlertDialog
      open={!!pending}
      onOpenChange={(open) => {
        if (!open) onClose(false);
      }}
    >
      {/* A fresh form for each move, with that stage's default for telling them. */}
      {pending && (
        <MoveForm
          key={`${pending.to}:${pending.applicants.map((a) => a.id).join()}`}
          pending={pending}
          onClose={onClose}
        />
      )}
    </AlertDialog>
  );
}

function MoveForm({
  pending,
  onClose,
}: {
  pending: PendingMove;
  onClose: (moved: boolean) => void;
}) {
  const move = useMoveApplicants();
  const [tell, setTell] = useState(NOTIFIED_APPLICATION_STATUSES.includes(pending.to));
  const [message, setMessage] = useState("");
  const [close, setClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const one = pending.applicants.length === 1 ? pending.applicants[0] : undefined;
  const from = new Set(pending.applicants.map((a) => a.status));
  const fromLabel = from.size === 1 ? stageLabel([...from][0] ?? "") : null;
  const who = one ? nameOf(one) : `${pending.applicants.length} applicants`;
  const them = one?.candidate?.firstName ?? "them";
  const declining = pending.to === "declined";
  async function confirm() {
    setBusy(true);
    try {
      const moved = await move(pending.applicants, pending.to, { tell, message, close });
      onClose(moved > 0);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          Move {who}
          {fromLabel ? ` from ${fromLabel}` : ""} to {stageLabel(pending.to)}?
        </AlertDialogTitle>
        <AlertDialogDescription className="sr-only">
          Choose whether to tell {them}, add a message and close the conversation.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="grid gap-4">
        <div className="flex items-center gap-2">
          <Checkbox id="move-tell" checked={tell} onCheckedChange={(on) => setTell(on === true)} />
          <Label htmlFor="move-tell">Tell {them}</Label>
        </div>
        {tell && (
          <div className="grid gap-2">
            <Label htmlFor="move-message">Message (optional)</Label>
            <Textarea
              id="move-message"
              rows={3}
              maxLength={2000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={one ? `Write to ${them}…` : "Hi {firstName}, …"}
            />
            {!one && (
              <p className="text-muted-foreground text-xs">
                Each person gets it with their own name for {"{firstName}"}.
              </p>
            )}
          </div>
        )}
        <div className="grid gap-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id="move-close"
              checked={close}
              onCheckedChange={(on) => setClose(on === true)}
            />
            <Label htmlFor="move-close">Close the conversation</Label>
          </div>
          {close && (
            <p className="pl-6 text-muted-foreground text-xs">
              {one ? `${them} can't` : "They can't"} write back until you reopen it.
            </p>
          )}
        </div>
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <AlertDialogAction
          disabled={busy}
          variant={declining ? "destructive" : "default"}
          onClick={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          {declining ? "Not progressing" : `Move to ${stageLabel(pending.to)}`}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

/**
 * Where an application is up to, as a button that moves it: pick a stage, then confirm in the move
 * dialog (D-51). Beside Send in a conversation, where the next step usually comes up.
 */
export function StageMenu({ applicant }: { applicant: Movable }) {
  const [pending, setPending] = useState<PendingMove | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="sm" variant="outline">
            <span className="text-muted-foreground">Stage:</span>
            {stageLabel(applicant.status)}
            <ChevronDownIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top">
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {SALON_APPLICATION_STATUSES.map((s) => (
            <DropdownMenuItem
              key={s.value}
              disabled={s.value === applicant.status}
              variant={s.value === "declined" ? "destructive" : "default"}
              onSelect={() => setPending({ applicants: [applicant], to: s.value })}
            >
              {stageLabel(s.value)}
              {s.value === applicant.status && (
                <CheckIcon className="ml-auto" aria-label="Where it is now" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <MoveDialog pending={pending} onClose={() => setPending(null)} />
    </>
  );
}
