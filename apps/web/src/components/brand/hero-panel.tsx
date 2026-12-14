/**
 * The home page's photo panel (D-68): three photos of people at work fading from one to the next
 * on a teal panel, with a featured job, Verified salons and a job seeker's profile floating over
 * it, each drifting a little with the mouse. Beside the headline and the search on a wide screen
 * only (the page hides it below `xl`); a phone goes straight to the search. The photos are from
 * Unsplash (free licence); D-68 lists them.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { Logomark } from "@salonstaff/ui/logomark";
import { type ReactNode, useEffect, useRef } from "react";
import barberAtWork from "@/assets/home/barber-at-work.webp";
import facialTreatment from "@/assets/home/facial-treatment.webp";
import profilePhoto from "@/assets/home/profile-photo.webp";
import stylistAtBasin from "@/assets/home/stylist-at-basin.webp";
import { shortAgo } from "@/lib/format";
import { AppLink } from "../app-link";
import { type ListedJob, payLabel } from "./job-card";
import { BrandLogo, VerifiedTick } from "./parts";

/**
 * The photos, 6 seconds each. The first stays put underneath; the second fades in over it, then the
 * third over the second, then the third fades out to show the first again (`animate-hero-photo-*`
 * in styles.css), so the teal never shows through mid-fade. With reduced motion, only the first.
 */
const PHOTOS = [
  { src: stylistAtBasin, alt: "A stylist laughing as she washes a client’s hair", animate: "" },
  { src: barberAtWork, alt: "", animate: "opacity-0 animate-hero-photo-2 motion-reduce:hidden" },
  { src: facialTreatment, alt: "", animate: "opacity-0 animate-hero-photo-3 motion-reduce:hidden" },
];

/** A white card floating over the photo. */
const floating = "bg-white text-stone-900 shadow-[0_18px_40px_rgba(0,0,0,0.22)]";

/**
 * Follows the mouse anywhere on the page: `--drift-x` and `--drift-y` on the panel, from -1 at the
 * window's left or top edge to 1 at the right or bottom, back to 0 when it leaves the window. Not
 * for touch, or with reduced motion.
 */
function useDrift() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = ref.current;
    if (!panel || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = 0;
    let y = 0;
    let frame = 0;
    const apply = () => {
      frame = 0;
      panel.style.setProperty("--drift-x", x.toFixed(3));
      panel.style.setProperty("--drift-y", y.toFixed(3));
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      x = (event.clientX / window.innerWidth) * 2 - 1;
      y = (event.clientY / window.innerHeight) * 2 - 1;
      frame ||= requestAnimationFrame(apply);
    };
    const leave = () => {
      x = 0;
      y = 0;
      frame ||= requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("mouseleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("mouseleave", leave);
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

/**
 * A layer that drifts with the mouse: `depth` px at the window's edge, more for what's nearer (the
 * cards) than what's behind (the photo); negative goes the other way (the S, furthest back). It
 * eases to each new place, so it glides rather than tracks.
 */
function Drift({
  depth,
  className,
  children,
}: {
  depth: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn("transition-transform duration-700 ease-out", className)}
      style={{
        transform: `translate3d(calc(var(--drift-x, 0) * ${depth}px), calc(var(--drift-y, 0) * ${depth}px), 0)`,
      }}
    >
      {children}
    </div>
  );
}

export function HeroPanel({ job, className }: { job: ListedJob | undefined; className?: string }) {
  const ref = useDrift();
  return (
    <div
      ref={ref}
      className={cn(
        "relative isolate flex min-h-[640px] items-center justify-center overflow-hidden rounded-[28px] bg-teal p-12",
        className,
      )}
    >
      <Drift depth={-10} className="-right-[60px] -bottom-[90px] absolute">
        <Logomark className="block h-[520px] w-auto text-white opacity-[0.12]" />
      </Drift>
      <Drift depth={6} className="relative w-[70%]">
        <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-[#2b6470]">
          {PHOTOS.map((photo) => (
            <img
              key={photo.src}
              src={photo.src}
              alt={photo.alt}
              width={720}
              height={900}
              loading="lazy"
              decoding="async"
              className={cn("absolute inset-0 size-full object-cover", photo.animate)}
            />
          ))}
        </div>
      </Drift>
      {job && (
        <Drift depth={14} className="absolute top-14 left-9">
          <PanelJob job={job} />
        </Drift>
      )}
      <Drift depth={20} className="absolute top-[46%] right-9">
        <AppLink
          href="/how-we-verify"
          className={cn(
            floating,
            "inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-2.5 font-semibold text-[13px] shadow-[0_12px_30px_rgba(0,0,0,0.2)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-white/60",
          )}
        >
          <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
            <circle cx="12" cy="12" r="11" className="fill-teal" />
            <path
              d="M7.5 12.3l3 3 6-6.3"
              fill="none"
              className="stroke-white"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Verified salons
        </AppLink>
      </Drift>
      <Drift depth={12} className="absolute right-9 bottom-11">
        <ExampleProfile />
      </Drift>
    </div>
  );
}

/** A job (a featured one at random, D-68), linked to its ad. */
function PanelJob({ job }: { job: ListedJob }) {
  const meta = [`${job.suburb}, ${job.state}`, payLabel(job)].filter(Boolean).join(" · ");
  return (
    <AppLink
      preload
      href={job.path}
      className={cn(
        floating,
        "block w-[268px] rounded-[18px] px-4 py-3.5 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-white/60",
      )}
    >
      <span className="flex items-center gap-2">
        <BrandLogo
          name={job.salon.name}
          logoUrl={job.salon.logoUrl}
          className="size-[26px] rounded-lg text-[10px]"
        />
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-stone-600 text-xs">
          <span className="truncate">{job.salon.name}</span>
          {job.salon.verified && <VerifiedTick className="size-[13px]" />}
        </span>
        {job.publishedAt && (
          <span className="shrink-0 text-[11px] text-stone-600">{shortAgo(job.publishedAt)}</span>
        )}
      </span>
      <span className="mt-2 line-clamp-2 font-semibold text-base leading-[1.3]">{job.title}</span>
      <span className="mt-0.5 block truncate text-stone-600 text-xs">{meta}</span>
    </AppLink>
  );
}

/** What a job seeker's profile looks like to a salon: an illustration, so hidden from screen readers. */
function ExampleProfile() {
  return (
    <div
      aria-hidden
      className={cn(floating, "flex w-[250px] items-center gap-3 rounded-[18px] px-4 py-3.5")}
    >
      <span className="size-[52px] shrink-0 rounded-full border-2 border-green-700 p-[3px]">
        <img
          src={profilePhoto}
          alt=""
          width={112}
          height={112}
          loading="lazy"
          decoding="async"
          className="size-full rounded-full object-cover"
        />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[22px] leading-[1.05]">Jess Demo</span>
        <span className="mt-0.5 block text-stone-600 text-xs">Colourist · Surry Hills</span>
        <span className="mt-1 block text-stone-600 text-xs">
          Profile <span className="font-semibold text-green-700">Strong</span>
        </span>
      </span>
    </div>
  );
}
