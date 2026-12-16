/**
 * An applicant's whole profile, the same wherever a salon sees one (D-77): beside the applicants
 * list, on an application's page, beside a conversation and on their profile's own page. Who they
 * are and how to reach them; then the application, always in view (the job, where they're up to,
 * the next step, their cover note); then the rest of their profile in sections that fold: about
 * them, verification, portfolio, skills, where they've worked, qualifications and endorsements. A
 * folded section stays folded for the next applicant.
 *
 * What the list or the conversation already knows shows at once; the rest of the profile loads
 * beside it (`useCandidate`), unless the page loaded it already.
 */
import {
  formatPay,
  nextApplicationStatus,
  type SalonApplicationStatus,
  WEEKDAYS,
} from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@salonstaff/ui/components/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import { Spinner } from "@salonstaff/ui/components/spinner";
import { cn } from "@salonstaff/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { CheckIcon, ChevronDown } from "lucide-react";
import { type ElementType, type ReactNode, useEffect, useState } from "react";
import {
  Checks,
  experienceOf,
  MoveDialog,
  NEXT_STEP_LABEL,
  type PendingMove,
  StageBadge,
  stageLabel,
  yearsOf,
} from "@/components/applicant-bits";
import { ContactActions } from "@/components/contact-actions";
import { PersonAvatar } from "@/components/person-avatar";
import { PortfolioGallery } from "@/components/portfolio-gallery";
import {
  EndorsementList,
  FullyVerified,
  handleOf,
  QualificationList,
  SkillsList,
  VerificationPanel,
  WorkHistory,
} from "@/components/profile-view";
import { api, type Schemas } from "@/lib/api";
import { ago, employmentLabel, formatDate, rightToWorkLabel, roleLabel } from "@/lib/format";

type Candidate = Schemas["Candidate"];
type Status = SalonApplicationStatus;

/** The stages a salon moves someone through, in order. Not progressing sits apart. */
const FUNNEL: Status[] = ["submitted", "viewed", "shortlisted", "interview", "hired"];

/** The application the profile is open for. */
export interface ProfileApplication {
  id: string;
  status: string;
  jobId: string;
  jobTitle: string;
  createdAt: string;
  coverNote: string | null;
  /** Which salon, when the list in view has several. */
  salonName?: string;
}

// The profiles opened this visit, so stepping back to someone shows them at once.
const loaded = new Map<string, Candidate>();

/** Someone's full profile, for a salon: the one the page loaded, or fetched (and kept). */
export function useCandidate(salonId: string, candidateId: string, initial?: Candidate) {
  const key = `${salonId}/${candidateId}`;
  const [candidate, setCandidate] = useState<Candidate | undefined>(initial ?? loaded.get(key));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (initial) {
      loaded.set(key, initial);
      setCandidate(initial);
      return;
    }
    let current = true;
    setCandidate(loaded.get(key));
    setFailed(false);
    void api
      .GET("/v1/employer/salons/{salonId}/candidates/{userId}", {
        params: { path: { salonId, userId: candidateId } },
      })
      .then((result) => {
        if (!current) return;
        if (result.data) {
          loaded.set(key, result.data);
          setCandidate(result.data);
        } else setFailed(true);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [key, salonId, candidateId, initial]);
  return { candidate, failed };
}

export function ApplicantProfile({
  salonId,
  salonName,
  candidateId,
  name,
  photoUrl,
  person,
  verification,
  full,
  application,
  onMove,
  inConversation = false,
  page = false,
  title,
  description,
}: {
  salonId: string;
  salonName?: string;
  candidateId: string;
  /** "Jess Demo", or "Deleted account". */
  name: string;
  photoUrl: string | null;
  /** What the list or conversation knows of them; null once they've deleted their account. */
  person: Schemas["CandidateSummary"] | null;
  verification: Schemas["Verification"];
  /** Their full profile, when the page loaded it. */
  full?: Candidate;
  application?: ProfileApplication;
  /** Moves the application: the panel's, which has keys for it. Otherwise it asks here. */
  onMove?: (to: Status) => void;
  /** Beside the conversation with them: no Message button. */
  inConversation?: boolean;
  /** On a page of its own: the name is the page's title, and there's no "Full profile" link. */
  page?: boolean;
  /** In a sheet, the dialog's title and description. */
  title?: ElementType;
  description?: ElementType;
}) {
  const { candidate, failed } = useCandidate(salonId, candidateId, full);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const p = candidate?.profile;
  const firstName = person?.firstName ?? p?.firstName ?? "";
  const Title = title ?? (page ? "h1" : "h2");
  const Description = description ?? "p";

  const move = (to: Status) => {
    if (!application || to === application.status) return;
    if (onMove) return onMove(to);
    setPending({
      applicants: [
        {
          id: application.id,
          status: application.status,
          salon: { id: salonId, name: salonName },
          job: { title: application.jobTitle },
          candidate: person ? { firstName: person.firstName, lastName: person.lastName } : null,
        },
      ],
      to,
    });
  };

  // What they're after and when they can start: only in the full profile.
  const today = new Date().toISOString().slice(0, 10);
  const pay = p?.payMin ? formatPay(p.payMin, null, p.payPeriod) : null;
  const days = p ? WEEKDAYS.filter((d) => p.availableDays.includes(d.value)) : [];
  const others = (candidate?.applications ?? []).filter((a) => a.id !== application?.id);

  return (
    <div className="space-y-5 text-sm">
      {/* Who they are, and how to get in touch. */}
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <PersonAvatar
            name={name}
            photoUrl={photoUrl ?? p?.photoUrl}
            className={page ? "size-20" : "size-14"}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Title
                data-slot={page ? "page-title" : undefined}
                className={cn(
                  "flex items-center gap-1.5 text-foreground",
                  page ? "font-semibold text-2xl tracking-tight" : "font-semibold text-base",
                )}
              >
                {name}
                {candidate && candidate.verification.level >= 2 && <FullyVerified />}
              </Title>
              {p?.openToWork && <Badge variant="secondary">Open to work</Badge>}
            </div>
            {(person?.headline ?? p?.headline) && (
              <p className={cn("text-foreground", page && "text-base")}>
                {person?.headline ?? p?.headline}
              </p>
            )}
            {person && (
              <Description className="text-muted-foreground text-sm">
                {person.suburb} {person.state} · {experienceOf(person.yearsExperience)}
              </Description>
            )}
          </div>
        </div>
        {person &&
          (candidate ? (
            <ContactActions
              salonId={salonId}
              candidateId={candidateId}
              firstName={firstName}
              contact={
                inConversation ? { ...candidate.contact, message: false } : candidate.contact
              }
              size="sm"
            >
              {!page && (
                <Button asChild size="sm" variant="outline">
                  <Link
                    to="/employer/$salonId/candidates/$id"
                    params={{ salonId, id: candidateId }}
                  >
                    Full profile
                  </Link>
                </Button>
              )}
            </ContactActions>
          ) : failed ? (
            <p className="text-muted-foreground">Couldn't load the rest of their profile.</p>
          ) : (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Spinner /> Loading their profile…
            </p>
          ))}
      </div>

      {/* The application: what they applied for, where they're up to and the next step. Always
          in view, never folded: it's what you act on. */}
      {application && (
        <section aria-label="Their application" className="space-y-3">
          <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p>
                  Applied for{" "}
                  <Link
                    to="/employer/$salonId/jobs/$id"
                    params={{ salonId, id: application.jobId }}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {application.jobTitle}
                  </Link>
                </p>
                <p className="text-muted-foreground text-xs">
                  {application.salonName && `${application.salonName} · `}
                  {ago(application.createdAt)}
                </p>
              </div>
              <StageBadge status={application.status} />
            </div>
            <StageActions
              status={application.status as Status}
              firstName={firstName}
              onMove={move}
            />
            {application.coverNote && (
              <div className="space-y-1 border-t pt-3">
                <p className="text-muted-foreground text-xs">Their cover note</p>
                <p className="whitespace-pre-line">{application.coverNote}</p>
              </div>
            )}
          </div>
          {others.length > 0 && (
            <p className="text-muted-foreground">
              Also applied for{" "}
              {others.map((other, i) => (
                <span key={other.id}>
                  {i > 0 && ", "}
                  <Link
                    to="/employer/$salonId/applications/$id"
                    params={{ salonId, id: other.id }}
                    className="text-foreground underline"
                  >
                    {other.jobTitle}
                  </Link>{" "}
                  ({stageLabel(other.status)})
                </span>
              ))}
              .
            </p>
          )}
        </section>
      )}

      {/* On their profile's own page: every application to this salon, also always in view. */}
      {!application && others.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">Applied to your salon</h2>
          <div className="rounded-lg border bg-muted/40 p-3">
            <ul className="space-y-2">
              {others.map((other) => (
                <li key={other.id} className="flex items-start justify-between gap-3">
                  <span>
                    <Link
                      to="/employer/$salonId/applications/$id"
                      params={{ salonId, id: other.id }}
                      className="font-medium hover:underline"
                    >
                      {other.jobTitle}
                    </Link>
                    <span className="block text-muted-foreground text-xs">
                      {formatDate(other.createdAt)}
                    </span>
                  </span>
                  <StageBadge status={other.status} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* The rest of their profile, in sections that fold. */}
      <div className="border-b">
        {person && (
          <Section id="about" title="About them">
            <div className="space-y-3">
              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2">
                <Fact label="Experience">{yearsOf(person.yearsExperience)}</Fact>
                <Fact label="Lives in">
                  {person.suburb} {person.state}
                </Fact>
                <Fact label="Work rights">{rightToWorkLabel(person.rightToWork)}</Fact>
                {person.roles.length > 0 && (
                  <Fact label="Looking for">{person.roles.map(roleLabel).join(", ")}</Fact>
                )}
                {p && p.employmentTypes.length > 0 && (
                  <Fact label="Job types">{p.employmentTypes.map(employmentLabel).join(", ")}</Fact>
                )}
                {p && (
                  <Fact label="Can start">
                    {p.availableFrom && p.availableFrom > today
                      ? formatDate(p.availableFrom)
                      : "Now"}
                  </Fact>
                )}
                {days.length > 0 && <Fact label="Days">{days.map((d) => d.label).join(", ")}</Fact>}
                {p?.travelKm != null && <Fact label="Will travel">Up to {p.travelKm} km</Fact>}
                {pay && <Fact label="Pay">From {pay}</Fact>}
                {p?.instagram && (
                  <Fact label="Instagram">
                    <a
                      href={`https://www.instagram.com/${handleOf(p.instagram)}`}
                      target="_blank"
                      rel="noreferrer nofollow"
                      className="underline"
                    >
                      @{handleOf(p.instagram)}
                    </a>
                  </Fact>
                )}
                {p?.tiktok && (
                  <Fact label="TikTok">
                    <a
                      href={`https://www.tiktok.com/@${handleOf(p.tiktok)}`}
                      target="_blank"
                      rel="noreferrer nofollow"
                      className="underline"
                    >
                      @{handleOf(p.tiktok)}
                    </a>
                  </Fact>
                )}
              </dl>
              {p?.about && (
                <p className="whitespace-pre-line border-t pt-3 leading-relaxed">{p.about}</p>
              )}
            </div>
          </Section>
        )}

        <Section id="verification" title="Verification">
          {candidate ? (
            <div className="space-y-3">
              <VerificationPanel
                verification={candidate.verification}
                education={candidate.education}
              />
              <p className="border-t pt-3 text-muted-foreground text-xs">
                Checked by Salon Staff. We keep only the verification ID, never copies of ID
                documents.
              </p>
            </div>
          ) : (
            <Checks applicant={{ verification }} />
          )}
        </Section>

        {candidate && candidate.portfolio.length > 0 && (
          <Section id="portfolio" title={`Portfolio (${candidate.portfolio.length})`}>
            <PortfolioGallery items={candidate.portfolio} name={firstName} />
          </Section>
        )}

        {p && (p.specialties.length > 0 || p.brands.length > 0) && (
          <Section id="skills" title="Specialties and skills">
            <SkillsList specialties={p.specialties} brands={p.brands} />
          </Section>
        )}

        {candidate && candidate.experience.length > 0 && (
          <Section id="work" title="Where they've worked">
            <WorkHistory experience={candidate.experience} />
          </Section>
        )}

        {candidate && candidate.education.length > 0 && (
          <Section id="qualifications" title="Qualifications">
            <QualificationList education={candidate.education} />
          </Section>
        )}

        {candidate && candidate.endorsements.length > 0 && (
          <Section id="endorsements" title={`Endorsements (${candidate.endorsements.length})`}>
            <EndorsementList endorsements={candidate.endorsements} />
          </Section>
        )}
      </div>

      {!onMove && <MoveDialog pending={pending} onClose={() => setPending(null)} />}
    </div>
  );
}

/** What to do next: move them on a stage, not progressing (or reconsider), or any stage. */
function StageActions({
  status,
  firstName,
  onMove,
}: {
  status: Status;
  firstName: string;
  onMove: (to: Status) => void;
}) {
  const step = status === "declined" ? null : nextApplicationStatus(status);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {step && (
        <Button size="sm" onClick={() => onMove(step)}>
          {NEXT_STEP_LABEL[step]} {firstName}
        </Button>
      )}
      {status === "declined" ? (
        <Button size="sm" variant="outline" onClick={() => onMove("viewed")}>
          Reconsider
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="text-destructive"
          onClick={() => onMove("declined")}
        >
          Not progressing
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost">
            Move to…
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {FUNNEL.map((s) => (
            <DropdownMenuItem key={s} disabled={s === status} onSelect={() => onMove(s)}>
              {stageLabel(s)}
              {s === status && <CheckIcon className="ml-auto" aria-label="Where they are" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// The sections folded, kept in the browser so a section stays folded from one applicant to the
// next.
const FOLDED_KEY = "salon-staff:folded-profile-sections";

function readFolded(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** A part of the profile, under a heading that folds it away. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  useEffect(() => setOpen(!readFolded().includes(id)), [id]);
  const change = (next: boolean) => {
    setOpen(next);
    try {
      const folded = new Set(readFolded());
      if (next) folded.delete(id);
      else folded.add(id);
      localStorage.setItem(FOLDED_KEY, JSON.stringify([...folded]));
    } catch {
      // Private browsing: it just won't be remembered.
    }
  };
  return (
    <Collapsible open={open} onOpenChange={change} className="border-t py-3">
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 rounded-sm text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        {title}
        <ChevronDown
          aria-hidden
          className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-3">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}
