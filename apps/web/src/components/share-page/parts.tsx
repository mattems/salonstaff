/**
 * What every style of the share page (D-60) is made of: the bar at the top, getting in touch,
 * sharing, the photo, the facts, portfolio tiles and the footer. Each style (`editorial.tsx`,
 * `card.tsx`, `lookbook.tsx`) lays them out its own way. The colours and the serif are the app's
 * brand (D-45), from `styles.css`.
 */
import {
  BRAND,
  ENDORSEMENT_RELATIONSHIPS,
  labelFor,
  RIGHT_TO_WORK_BASES,
  WEEKDAYS,
} from "@salonstaff/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@salonstaff/ui/components/dialog";
import { cn } from "@salonstaff/ui/lib/utils";
import { Logomark } from "@salonstaff/ui/logomark";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight, Share } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { ContactActions, type ContactLook } from "@/components/contact-actions";
import { selectClass } from "@/components/form";
import { PortfolioLightbox } from "@/components/portfolio-gallery";
import { duration } from "@/components/profile-view";
import type { Schemas } from "@/lib/api";
import { showsIdCheck, useFeatures } from "@/lib/features";
import { employmentLabel, formatDate, formatMonth, initials } from "@/lib/format";
import { type Me, signInPath } from "@/lib/session";

export type Shared = Schemas["SharedProfile"];
export type Profile = Shared["profile"];
export type Tone = "light" | "dark";

export interface StyleProps {
  shared: Shared;
  me: Me | null;
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

const PILL_SIZES = {
  sm: "h-10 px-4 text-sm",
  md: "h-12 px-5 text-[15px]",
  lg: "h-[52px] px-7 text-base",
} as const;

const PILL_LOOKS = {
  light: {
    solid: "bg-stone-900 text-bone",
    outline: "border border-stone-900 text-stone-900 hover:bg-stone-900/5",
  },
  dark: {
    solid: "bg-night-text text-night",
    outline: "border border-night-text text-night-text hover:bg-white/5",
  },
} as const;

/** The app's Pill: ink filled for the main action, an outline beside it (D-44). */
export const pill = (tone: Tone, kind: "solid" | "outline", size: keyof typeof PILL_SIZES = "lg") =>
  cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 disabled:pointer-events-none disabled:opacity-50",
    kind === "solid" && "hover:opacity-85",
    PILL_SIZES[size],
    PILL_LOOKS[tone][kind],
  );

// ---------------------------------------------------------------------------
// The bar at the top: the logo, home, and the way back for someone signed in
// ---------------------------------------------------------------------------

export function TopBar({ me, tone = "light" }: { me: Me | null; tone?: Tone }) {
  return (
    <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-6">
      <Link
        to="/"
        aria-label={`${BRAND.name} home`}
        className="rounded-md transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40"
      >
        <Logomark className="h-10 w-auto" />
      </Link>
      {me && (
        <Link
          to={me.kind === "salon" ? "/employer" : "/account"}
          className={pill(tone, "outline", "sm")}
        >
          Dashboard
        </Link>
      )}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Getting in touch (D-13): only from a salon's team
// ---------------------------------------------------------------------------

/**
 * Whether to offer "Contact": to salons, and to anyone signed out (who may be one). A job seeker's
 * account has no way to contact another (D-61).
 */
export const offersContact = ({ shared, me }: StyleProps) =>
  !!shared.viewer || !me || me.kind === "salon";

/** "Contact Jess", opening how: a salon's ways to get in touch, or signing in to get them. */
export function ContactButton({
  shared,
  me,
  tone = "light",
  size = "lg",
  className,
}: StyleProps & { tone?: Tone; size?: keyof typeof PILL_SIZES; className?: string }) {
  const { firstName } = shared.profile;
  if (!offersContact({ shared, me })) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={cn(pill(tone, "solid", size), className)}>
          Contact {firstName}
        </button>
      </DialogTrigger>
      <DialogContent className="gap-6 rounded-3xl bg-bone p-7 text-stone-900 ring-hairline sm:max-w-md sm:p-8">
        <DialogHeader className="gap-1.5">
          <DialogTitle className="font-display font-normal text-4xl leading-tight">
            Contact {firstName}
          </DialogTitle>
          <DialogDescription className="text-[15px] text-stone-600">
            Salons on {BRAND.name} can message {firstName} or ask for a number.
          </DialogDescription>
        </DialogHeader>
        <Reach shared={shared} me={me} />
      </DialogContent>
    </Dialog>
  );
}

/** The dialog is always light, on every style: ink pills, each as wide as it can be. */
const DIALOG_LOOK: ContactLook = {
  solid: cn(pill("light", "solid", "md"), "flex-1"),
  outline: cn(pill("light", "outline", "md"), "flex-1"),
  muted: "text-stone-600",
};

function Reach({ shared, me }: StyleProps) {
  const { firstName } = shared.profile;
  const salons = shared.viewer?.salons ?? [];
  const [salonId, setSalonId] = useState(salons[0]?.id);
  // From the router, not `window`: the server renders this link too.
  const here = useLocation({ select: (location) => location.pathname });

  if (!shared.viewer) {
    return me ? (
      <Link
        to="/employer/onboarding"
        search={{ next: here }}
        className={cn(DIALOG_LOOK.solid, "w-full")}
      >
        Add your salon to contact {firstName}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    ) : (
      <a href={signInPath(here, "employer")} className={cn(DIALOG_LOOK.solid, "w-full")}>
        Sign in or list your salon free
        <ArrowRight className="size-4" aria-hidden />
      </a>
    );
  }
  const chosen = salons.find((s) => s.id === salonId);
  if (!chosen) {
    return <p className="text-sm text-stone-600">You can't contact this person.</p>;
  }
  return (
    <div className="space-y-4">
      {salons.length > 1 && (
        <label className="flex items-center gap-3 text-sm">
          <span className="shrink-0 text-stone-600">Contact as</span>
          <select
            className={cn(
              selectClass,
              "h-11 rounded-xl border-hairline bg-white px-3 focus-visible:border-teal focus-visible:ring-teal/30",
            )}
            value={chosen.id}
            onChange={(event) => setSalonId(event.target.value)}
          >
            {salons.map((salon) => (
              <option key={salon.id} value={salon.id}>
                {salon.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <ContactActions
        key={chosen.id}
        salonId={chosen.id}
        candidateId={chosen.candidateId}
        firstName={firstName}
        contact={chosen.contact}
        look={DIALOG_LOOK}
      />
      <div className="border-hairline border-t pt-4">
        <Link
          to="/employer/$salonId/candidates/$id"
          params={{ salonId: chosen.id, id: chosen.candidateId }}
          className="inline-flex items-center gap-1.5 font-semibold text-sm underline-offset-4 hover:underline"
        >
          See {firstName}'s full profile
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

/** Shares the page's link: the phone's share sheet where there is one, else copies it. */
export function ShareButton({
  shared,
  tone = "light",
  iconOnly = false,
  size = "lg",
  className,
}: {
  shared: Shared;
  tone?: Tone;
  iconOnly?: boolean;
  size?: keyof typeof PILL_SIZES;
  className?: string;
}) {
  async function share() {
    // Without `?style=`: that's only for someone previewing a style.
    const url = `${window.location.origin}${window.location.pathname}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${shared.name} on ${BRAND.name}`, url });
      } catch {
        // They closed the share sheet.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy the link. Copy it from the address bar.");
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      aria-label={iconOnly ? `Share ${shared.profile.firstName}'s profile` : undefined}
      className={cn(pill(tone, "outline", size), iconOnly && "aspect-square px-0", className)}
    >
      <Share className="size-4" aria-hidden />
      {!iconOnly && "Share"}
    </button>
  );
}

/**
 * On a phone: Contact and Share held at the bottom of the screen, and room under the page for
 * them. Visitors mostly come from a link on Instagram or TikTok, on their phone.
 */
export function PhoneBar({ shared, me, tone = "light" }: StyleProps & { tone?: Tone }) {
  const dark = tone === "dark";
  return (
    <>
      <div className={cn("h-24 md:hidden", dark && "bg-night")} aria-hidden />
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden",
          dark ? "border-night-line bg-night/95" : "border-hairline bg-bone/95",
        )}
      >
        <ContactButton shared={shared} me={me} tone={tone} className="flex-1" />
        <ShareButton
          shared={shared}
          tone={tone}
          iconOnly
          className={offersContact({ shared, me }) ? "" : "flex-1"}
        />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Who they are
// ---------------------------------------------------------------------------

/** Their photo, round, or their initials on teal. Size it with `className`. */
export function Photo({ shared, className }: { shared: Shared; className?: string }) {
  const { photoUrl } = shared.profile;
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={shared.name}
        className={cn("aspect-square shrink-0 rounded-full object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex aspect-square shrink-0 items-center justify-center rounded-full bg-teal font-display text-white",
        className,
      )}
    >
      {initials(shared.name)}
    </span>
  );
}

/** The tick by the name: ID and right to work both checked by Salon Staff (D-13). */
export function VerifiedSeal({ tone = "light", className }: { tone?: Tone; className?: string }) {
  return (
    <span title="ID and right to work checked by Salon Staff" className="inline-flex shrink-0">
      <svg viewBox="0 0 24 24" className={cn("size-8", className)} aria-hidden>
        <circle
          cx="12"
          cy="12"
          r="11"
          className={tone === "dark" ? "fill-teal-light" : "fill-teal"}
        />
        <path
          d="M7.5 12.3l3 3 6-6.3"
          fill="none"
          className={tone === "dark" ? "stroke-night" : "stroke-white"}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="sr-only">Verified: ID and right to work checked by Salon Staff</span>
    </span>
  );
}

export const handleOf = (value: string) => value.replace(/^@/, "");

/** Their Instagram and TikTok, as links. */
export function socials(p: Profile) {
  return [
    p.instagram && {
      label: `@${handleOf(p.instagram)}`,
      href: `https://www.instagram.com/${handleOf(p.instagram)}`,
      site: "Instagram",
    },
    p.tiktok && {
      label: `@${handleOf(p.tiktok)}`,
      href: `https://www.tiktok.com/@${handleOf(p.tiktok)}`,
      site: "TikTok",
    },
  ].filter((s): s is { label: string; href: string; site: string } => !!s);
}

// ---------------------------------------------------------------------------
// When and where they can work
// ---------------------------------------------------------------------------

/** "Full time, part time or casual". */
const listOf = (items: string[]) =>
  items
    .map((item, i) => (i === 0 ? item : item.toLowerCase()))
    .join(", ")
    .replace(/, ([^,]*)$/, " or $1");

/** "Tue–Sat", "Every day", "Mon", or "3 days a week" when the days aren't in a row. */
export function daysOf(days: readonly string[]): string | null {
  const on = WEEKDAYS.map((d) => days.includes(d.value));
  const count = on.filter(Boolean).length;
  if (count === 0) return null;
  if (count === 7) return "Every day";
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (last - first + 1 !== count) return `${count} days a week`;
  const from = WEEKDAYS[first]?.label;
  const to = WEEKDAYS[last]?.label;
  return count === 1 ? (from ?? null) : `${from}–${to}`;
}

/** The facts salons look for first, in words. Null where they didn't say. */
export function factsOf(p: Profile) {
  const today = new Date().toISOString().slice(0, 10);
  const later = p.availableFrom && p.availableFrom > today ? p.availableFrom : null;
  return {
    place: `${p.suburb}, ${p.state}`,
    experience:
      p.yearsExperience === 0
        ? "Under a year of experience"
        : `${p.yearsExperience} ${p.yearsExperience === 1 ? "year" : "years"} experience`,
    /** For a big number: "8 yrs". */
    years:
      p.yearsExperience === 0
        ? "< 1 yr"
        : `${p.yearsExperience} yr${p.yearsExperience === 1 ? "" : "s"}`,
    days: daysOf(p.availableDays),
    work: p.employmentTypes.length ? listOf(p.employmentTypes.map(employmentLabel)) : null,
    start: later ? formatDate(later) : "Now",
    startsLater: !!later,
    travel: p.travelKm != null ? `${p.travelKm} km` : null,
  };
}

/** Big numbers for a strip across the page: only the ones they filled in. */
export function statsOf(p: Profile) {
  const f = factsOf(p);
  return [
    { value: f.years, label: "Experience" },
    f.days && { value: f.days, label: f.work ?? "Available" },
    { value: f.startsLater ? f.start.replace(/ \d{4}$/, "") : "Now", label: "Can start" },
    f.travel && { value: f.travel, label: "Will travel" },
  ].filter((s): s is { value: string; label: string } => !!s);
}

/** The week, with the days they can work filled in. */
export function WeekDots({
  days,
  tone = "light",
  className,
}: {
  days: readonly string[];
  tone?: Tone;
  className?: string;
}) {
  return (
    <ul className={cn("flex gap-1.5", className)}>
      {WEEKDAYS.map((day) => {
        const on = days.includes(day.value);
        return (
          <li
            key={day.value}
            className={cn(
              "flex size-10 items-center justify-center rounded-full text-[13px]",
              on
                ? tone === "dark"
                  ? "bg-night-text font-semibold text-night"
                  : "bg-stone-900 font-semibold text-bone"
                : tone === "dark"
                  ? "border border-night-line text-night-soft"
                  : "border border-hairline text-stone-600",
            )}
          >
            <span aria-hidden>{day.label[0]}</span>
            <span className="sr-only">
              {day.label}: {on ? "available" : "not available"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Work, references and checks
// ---------------------------------------------------------------------------

/** "Mar 2023 – now · 3 yrs 10 mos". */
export const whenOf = (item: Schemas["Experience"]) =>
  `${formatMonth(item.startMonth)} – ${item.endMonth ? formatMonth(item.endMonth) : "now"}`;
export const howLongOf = (item: Schemas["Experience"]) => duration(item.startMonth, item.endMonth);

/** "Owner, Willow & Ash Hair · Managed them". */
export function refereeLine(e: Schemas["Endorsement"]) {
  return [
    [e.refereeTitle, e.salonName].filter(Boolean).join(", "),
    e.relationship && labelFor(ENDORSEMENT_RELATIONSHIPS, e.relationship),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "On Salon Staff": the referee is on a salon's team here. */
export function OnSalonStaff({ e, tone = "light" }: { e: Schemas["Endorsement"]; tone?: Tone }) {
  if (!e.onSalonStaff) return null;
  return (
    <span
      className={cn(
        "inline-block rounded-full px-2.5 py-0.5 font-bold text-xs",
        tone === "dark" ? "bg-night-raised text-teal-light" : "bg-teal-soft text-teal",
      )}
    >
      On {BRAND.name}
    </span>
  );
}

/** What Salon Staff checked and passed. Never the verification IDs on a share page. */
export function useChecks(shared: Shared) {
  const features = useFeatures();
  const v = shared.verification;
  const basis = v.rightToWorkBasis ? labelFor(RIGHT_TO_WORK_BASES, v.rightToWorkBasis) : null;
  return [
    v.identity === "verified" && showsIdCheck(features, v.identity) && { label: "Identity" },
    v.rightToWork === "verified" && {
      label: "Right to work",
      detail: basis
        ? `${basis}${v.rightToWorkCheckedVia ? `, checked with ${v.rightToWorkCheckedVia}` : ""}`
        : null,
    },
    v.qualification === "verified" && { label: "Qualification" },
  ].filter((c): c is { label: string; detail?: string | null } => !!c);
}

export const CHECKS_NOTE =
  "Checked by Salon Staff. We keep only the verification ID, never copies of ID documents.";

/** A green tick, for a check passed. */
export function Tick({ tone = "light", className }: { tone?: Tone; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        "size-4 shrink-0",
        tone === "dark" ? "stroke-green-400" : "stroke-green-700",
        className,
      )}
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.3 2.3 4.7-5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Portfolio
// ---------------------------------------------------------------------------

/** Portfolio tiles that open the lightbox. `render` draws the tiles, given a way to open one. */
export function Portfolio({
  shared,
  render,
}: {
  shared: Shared;
  render: (open: (index: number) => void) => ReactNode;
}) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {render(setOpen)}
      <PortfolioLightbox
        items={shared.portfolio}
        name={shared.profile.firstName}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

/** One photo, as a button that opens it large. Its caption sits on it. */
export function Tile({
  shared,
  index,
  onOpen,
  natural = false,
  className,
}: {
  shared: Shared;
  index: number;
  onOpen: (index: number) => void;
  /** At the photo's own shape (a masonry column), not cropped to the tile. */
  natural?: boolean;
  className?: string;
}) {
  const item = shared.portfolio[index];
  if (!item) return null;
  const count = shared.portfolio.length;
  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      aria-label={`Open photo ${index + 1} of ${count}${item.caption ? `: ${item.caption}` : ""}`}
      className={cn(
        "group relative block w-full cursor-zoom-in overflow-hidden rounded-2xl bg-bone-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40",
        className,
      )}
    >
      <img
        src={item.imageUrl}
        alt={item.caption ?? "Portfolio photo"}
        loading="lazy"
        className={cn(
          "w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]",
          natural ? "h-auto" : "size-full",
        )}
      />
      {item.caption && (
        <span className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-white/90 px-3 py-1 text-left text-stone-900 text-xs">
          {item.caption}
        </span>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// The footer: a profile of your own, or hiring (each only to whoever can use it, D-61)
// ---------------------------------------------------------------------------

export function ShareFooter({
  shared,
  me,
  tone = "light",
}: {
  shared: Shared;
  me: Me | null;
  tone?: Tone;
}) {
  const dark = tone === "dark";
  const { firstName } = shared.profile;
  const tiles = [
    {
      overline: "For hair and beauty pros",
      title: dark ? "Your work deserves a page like this" : `Get your own ${BRAND.name} profile`,
      body: dark
        ? `Get your own ${BRAND.name} profile. Free, and ready in minutes.`
        : "Your work, experience and references on one page you can share anywhere. Free, and ready in minutes.",
      action: "Make my profile",
      href: signInPath("/account"),
      look: dark ? "bg-night-rose" : "bg-rose-tile",
    },
    {
      overline: "For salons",
      title: `Want to hire people like ${firstName}?`,
      body: `List your jobs with ${BRAND.name} and hear from stylists, colourists and therapists near you.`,
      action: "List a job",
      href: "/for-salons",
      look: dark ? "bg-night-sage" : "bg-sage-tile",
    },
  ].filter((tile) => (tile.action === "List a job" ? me?.kind !== "seeker" : me?.kind !== "salon"));
  return (
    <footer className={dark ? "bg-night text-night-text" : "text-stone-900"}>
      <div className={cn("mx-auto max-w-6xl px-4 pb-10 sm:px-6", dark ? "pt-16 sm:pt-20" : "pt-4")}>
        <div className={cn("grid gap-3 md:gap-4", tiles.length > 1 && "md:grid-cols-2")}>
          {tiles.map((tile) => (
            <div key={tile.action} className={cn("rounded-3xl p-7 sm:p-10", tile.look)}>
              {!dark && (
                <p className="font-bold text-stone-600 text-xs uppercase tracking-[0.08em]">
                  {tile.overline}
                </p>
              )}
              <h2
                className={cn(
                  "text-balance",
                  dark
                    ? "font-display text-4xl leading-[1.05] sm:text-[44px]"
                    : "mt-2.5 font-bold text-2xl tracking-tight sm:text-[28px] sm:leading-tight",
                )}
              >
                {tile.title}
              </h2>
              <p
                className={cn("mt-2.5 mb-6 max-w-md", dark ? "text-night-soft" : "text-stone-600")}
              >
                {tile.body}
              </p>
              <a href={tile.href} className={pill(tone, "solid", "md")}>
                {tile.action}
                <ArrowRight className="size-4" aria-hidden />
              </a>
            </div>
          ))}
        </div>
        <div
          className={cn(
            "mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-5 text-[13px]",
            dark ? "border-night-line text-night-soft" : "border-hairline text-stone-600",
          )}
        >
          <span>
            <strong className={dark ? "text-night-text" : "text-stone-900"}>{BRAND.name}</strong>
            {" · "}Hair and beauty jobs in Australia
          </span>
          <span className="flex gap-4">
            <Link to="/privacy" className="hover:underline">
              Privacy
            </Link>
            <Link to="/terms" className="hover:underline">
              Terms
            </Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
