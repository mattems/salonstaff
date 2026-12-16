/**
 * One applicant beside the list (D-17): their whole profile, as everywhere a salon sees one
 * (`ApplicantProfile`, D-77), under a bar to step through the list and close it. On a wide screen
 * it's a column beside the list; narrower, a sheet over it. J and K step through the list, S moves
 * them to the next stage and X marks them not progressing.
 */
import { Button } from "@salonstaff/ui/components/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@salonstaff/ui/components/sheet";
import { ChevronDown, ChevronUp, XIcon } from "lucide-react";
import { type ElementType, useEffect, useRef, useState } from "react";
import {
  type Applicant,
  MoveDialog,
  nameOf,
  nextStepOf,
  type PendingMove,
  type Status,
  statusOf,
} from "@/components/applicant-bits";
import { ApplicantProfile } from "@/components/applicant-profile";

/** The funnel, in order. Not progressing sits apart. */
const _FUNNEL: Status[] = ["submitted", "viewed", "shortlisted", "interview", "hired"];

export function ApplicantPanel({
  openId,
  items,
  onOpen,
  showSalon,
  docked,
}: {
  /** The application open, if any. */
  openId: string | undefined;
  /** The list it's open from, to step through. */
  items: Applicant[];
  onOpen: (id: string | undefined) => void;
  showSalon: boolean;
  /** Beside the list (a wide screen) rather than a sheet over it. */
  docked: boolean;
}) {
  // A move waiting for the salon to confirm it (D-51).
  const [pending, setPending] = useState<PendingMove | null>(null);
  // Kept while they're open, so moving someone out of the list in view doesn't close them.
  const [shown, setShown] = useState<Applicant | null>(null);
  const index = useRef(0);
  const found = openId ? items.findIndex((a) => a.id === openId) : -1;
  if (found >= 0) index.current = found;
  const live = found >= 0 ? items[found] : undefined;
  const applicant = live ?? (shown?.id === openId ? shown : undefined);

  useEffect(() => {
    if (live) setShown(live);
  }, [live]);

  // Gone from the list: the one after it has taken its place.
  const previous = found >= 0 ? items[found - 1] : items[index.current - 1];
  const next = found >= 0 ? items[found + 1] : items[index.current];

  function moveTo(to: Status) {
    if (!applicant || pending || statusOf(applicant) === to) return;
    setPending({ applicants: [applicant], to });
  }

  // Keys, while it's open and nobody is typing.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    const target = event.target as HTMLElement | null;
    if (!applicant || pending || event.metaKey || event.ctrlKey || event.altKey) return;
    if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
    const step = nextStepOf(applicant);
    if (event.key === "j" && next) onOpen(next.id);
    else if (event.key === "k" && previous) onOpen(previous.id);
    else if (event.key === "s" && step) moveTo(step);
    else if (event.key === "x" && statusOf(applicant) !== "declined") moveTo("declined");
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    if (!openId) return;
    const listener = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [openId]);

  const _person = applicant?.candidate;
  const position = found >= 0 ? `${found + 1} of ${items.length}` : null;
  // In the docked column a plain heading; in the sheet, the dialog's own title and description.
  const Title: ElementType = docked ? "h2" : SheetTitle;
  const Description: ElementType = docked ? "p" : SheetDescription;

  const details = applicant && (
    <>
      <div className="flex items-center gap-1 border-b px-3 py-2 text-muted-foreground text-xs">
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label="Previous applicant"
          disabled={!previous}
          onClick={() => previous && onOpen(previous.id)}
        >
          <ChevronUp />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label="Next applicant"
          disabled={!next}
          onClick={() => next && onOpen(next.id)}
        >
          <ChevronDown />
        </Button>
        {position}
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label="Close"
            onClick={() => onOpen(undefined)}
          >
            <XIcon />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <ApplicantProfile
          key={applicant.id}
          salonId={applicant.salon.id}
          salonName={applicant.salon.name}
          candidateId={applicant.candidateId}
          name={nameOf(applicant)}
          photoUrl={applicant.candidate?.photoUrl ?? null}
          person={applicant.candidate}
          verification={applicant.verification}
          application={{
            id: applicant.id,
            status: applicant.status,
            jobId: applicant.job.id,
            jobTitle: applicant.job.title,
            createdAt: applicant.createdAt,
            coverNote: applicant.coverNote,
            salonName: showSalon ? applicant.salon.name : undefined,
          }}
          onMove={moveTo}
          title={Title}
          description={Description}
        />
      </div>
    </>
  );

  const move = (
    <MoveDialog
      pending={pending}
      onClose={(moved) => {
        if (moved && applicant && pending)
          setShown({ ...applicant, status: pending.to, unreadMessages: 0 });
        setPending(null);
      }}
    />
  );

  // On a wide screen, a column beside the list: nothing of the list is hidden under it.
  if (docked) {
    if (!applicant) return move;
    return (
      <aside
        aria-label={nameOf(applicant)}
        className="sticky top-4 flex max-h-[calc(100svh-2rem)] w-[26rem] shrink-0 flex-col overflow-hidden rounded-lg border bg-card"
      >
        {details}
        {move}
      </aside>
    );
  }

  return (
    // Not modal: the list stays in view and clickable beside it.
    <Sheet open={!!applicant} modal={false} onOpenChange={(open) => !open && onOpen(undefined)}>
      <SheetContent
        showCloseButton={false}
        className="w-full gap-0 sm:max-w-md"
        onInteractOutside={(event) => event.preventDefault()}
      >
        {details}
      </SheetContent>
      {move}
    </Sheet>
  );
}
