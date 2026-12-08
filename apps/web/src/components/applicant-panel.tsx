/**
 * One applicant beside the list (D-17): who they are, what's verified, and moving them along the
 * funnel, without leaving the list. J and K step through the list, S moves them to the next stage
 * and X marks them not progressing.
 */
import { NOTIFIED_APPLICATION_STATUSES } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import { Kbd } from "@salonstaff/ui/components/kbd";
import { Label } from "@salonstaff/ui/components/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@salonstaff/ui/components/sheet";
import { cn } from "@salonstaff/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  type Applicant,
  Checks,
  NEXT_STEP_LABEL,
  nameOf,
  nextStepOf,
  StageBadge,
  type Status,
  stageLabel,
  statusOf,
  useMoveApplicants,
} from "@/components/applicant-bits";
import { PersonAvatar } from "@/components/person-avatar";
import { ago, rightToWorkLabel, roleLabel } from "@/lib/format";

/** The funnel, in order. Not progressing sits apart. */
const FUNNEL: Status[] = ["submitted", "viewed", "shortlisted", "interview", "hired"];

export function ApplicantPanel({
  openId,
  items,
  onOpen,
  showSalon,
}: {
  /** The application open, if any. */
  openId: string | undefined;
  /** The list it's open from, to step through. */
  items: Applicant[];
  onOpen: (id: string | undefined) => void;
  showSalon: boolean;
}) {
  const move = useMoveApplicants();
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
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

  async function moveTo(to: Status) {
    if (!applicant || busy || statusOf(applicant) === to) return;
    setBusy(true);
    try {
      if (await move([applicant], to, tell))
        setShown({ ...applicant, status: to, unreadMessages: 0 });
    } finally {
      setBusy(false);
    }
  }

  // Keys, while it's open and nobody is typing.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    const target = event.target as HTMLElement | null;
    if (!applicant || event.metaKey || event.ctrlKey || event.altKey) return;
    if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
    const step = nextStepOf(applicant);
    if (event.key === "j" && next) onOpen(next.id);
    else if (event.key === "k" && previous) onOpen(previous.id);
    else if (event.key === "s" && step) void moveTo(step);
    else if (event.key === "x" && statusOf(applicant) !== "declined") void moveTo("declined");
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    if (!openId) return;
    const listener = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [openId]);

  const person = applicant?.candidate;
  const status = applicant ? statusOf(applicant) : undefined;
  const step = applicant ? nextStepOf(applicant) : null;
  const at = status ? FUNNEL.indexOf(status) : -1;
  const position = found >= 0 ? `${found + 1} of ${items.length}` : null;

  return (
    // Not modal: the list stays in view and clickable beside it.
    <Sheet open={!!applicant} modal={false} onOpenChange={(open) => !open && onOpen(undefined)}>
      <SheetContent
        className="w-full gap-0 sm:max-w-lg"
        onInteractOutside={(event) => event.preventDefault()}
      >
        {applicant && (
          <>
            <div className="flex items-center gap-1 border-b px-4 py-2 pr-12 text-muted-foreground text-xs">
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label="Previous applicant (K)"
                title="Previous (K)"
                disabled={!previous}
                onClick={() => previous && onOpen(previous.id)}
              >
                <ChevronUp />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label="Next applicant (J)"
                title="Next (J)"
                disabled={!next}
                onClick={() => next && onOpen(next.id)}
              >
                <ChevronDown />
              </Button>
              {position}
              <Button asChild size="sm" variant="ghost" className="ml-auto">
                <Link
                  to="/employer/$salonId/applications/$id"
                  params={{ salonId: applicant.salon.id, id: applicant.id }}
                >
                  Open full page
                </Link>
              </Button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-4 text-sm">
              <SheetHeader className="flex-row items-center gap-3 p-0">
                <PersonAvatar
                  name={nameOf(applicant)}
                  photoUrl={person?.photoUrl}
                  className="size-12"
                />
                <div className="min-w-0">
                  <SheetTitle>{nameOf(applicant)}</SheetTitle>
                  <SheetDescription>
                    {applicant.job.title}
                    {showSalon && ` · ${applicant.salon.name}`} · applied {ago(applicant.createdAt)}
                  </SheetDescription>
                </div>
              </SheetHeader>

              <section className="space-y-3" aria-label="Stage">
                <div className="flex">
                  {FUNNEL.map((s, i) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={s === status ? "default" : "outline"}
                      disabled={busy}
                      aria-pressed={s === status}
                      onClick={() => void moveTo(s)}
                      className={cn(
                        "flex-1 rounded-none px-1 first:rounded-l-md last:rounded-r-md",
                        i > 0 && "-ml-px",
                        status !== "declined" && i < at && "bg-muted",
                      )}
                    >
                      {stageLabel(s)}
                    </Button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {step && (
                    <Button size="sm" disabled={busy} onClick={() => void moveTo(step)}>
                      {NEXT_STEP_LABEL[step]} {person?.firstName}
                      <Kbd className="bg-primary-foreground/20 text-primary-foreground">S</Kbd>
                    </Button>
                  )}
                  {status === "declined" ? (
                    <>
                      <StageBadge status="declined" />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void moveTo("viewed")}
                      >
                        Reconsider
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      className="text-destructive"
                      onClick={() => void moveTo("declined")}
                    >
                      Not progressing <Kbd>X</Kbd>
                    </Button>
                  )}
                  <div
                    className="ml-auto flex items-center gap-2"
                    title={`Moving them to ${NOTIFIED_APPLICATION_STATUSES.map(stageLabel).join(", ").toLowerCase()} sends them a notice`}
                  >
                    <Checkbox
                      id="panel-tell"
                      checked={tell}
                      onCheckedChange={(on) => setTell(on === true)}
                    />
                    <Label htmlFor="panel-tell" className="font-normal text-muted-foreground">
                      Tell them
                    </Label>
                  </div>
                </div>
              </section>

              {applicant.coverNote && (
                <Section title="Cover note">
                  <p className="whitespace-pre-line rounded-md bg-muted p-3">
                    {applicant.coverNote}
                  </p>
                </Section>
              )}

              {person && (
                <Section title="About">
                  <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1">
                    {person.headline && <Fact label="Headline">{person.headline}</Fact>}
                    <Fact label="Lives in">
                      {person.suburb} {person.state}
                    </Fact>
                    <Fact label="Experience">
                      {person.yearsExperience} {person.yearsExperience === 1 ? "year" : "years"}
                    </Fact>
                    <Fact label="Work rights">{rightToWorkLabel(person.rightToWork)}</Fact>
                    {person.roles.length > 0 && (
                      <Fact label="Roles">{person.roles.map(roleLabel).join(", ")}</Fact>
                    )}
                  </dl>
                </Section>
              )}

              <Section title="Checks">
                <Checks applicant={applicant} long />
                {!Object.values(applicant.verification).some((v) => v === "verified") && (
                  <p className="text-muted-foreground">Nothing verified yet.</p>
                )}
              </Section>

              {person && (
                <Section title="Messages">
                  <p className="mb-2 text-muted-foreground">
                    {applicant.unreadMessages > 0
                      ? `${applicant.unreadMessages} unread ${applicant.unreadMessages === 1 ? "reply" : "replies"} from ${person.firstName}.`
                      : applicant.lastMessageAt
                        ? `Last message ${ago(applicant.lastMessageAt)}.`
                        : "No messages yet."}
                  </p>
                  <Button
                    asChild
                    size="sm"
                    variant={applicant.unreadMessages ? "default" : "outline"}
                  >
                    <Link
                      to="/employer/messages"
                      search={{ salon: applicant.salon.id, with: applicant.candidateId }}
                    >
                      <MessageSquare aria-hidden />
                      {applicant.lastMessageAt ? "Open in Messages" : `Message ${person.firstName}`}
                    </Link>
                  </Button>
                </Section>
              )}
            </div>

            {person && (
              <SheetFooter className="flex-row border-t p-4">
                <Button asChild size="sm" variant="outline">
                  <Link
                    to="/employer/$salonId/candidates/$id"
                    params={{ salonId: applicant.salon.id, id: applicant.candidateId }}
                  >
                    Full profile
                  </Link>
                </Button>
                <p className="ml-auto self-center text-muted-foreground text-xs">
                  <Kbd>J</Kbd> <Kbd>K</Kbd> next and previous
                </p>
              </SheetFooter>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 font-medium text-muted-foreground text-xs">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}
