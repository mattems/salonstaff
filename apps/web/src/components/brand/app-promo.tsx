/**
 * The app's call to action (D-73): a teal panel with what the app does, the store badges, and a
 * phone playing a short story of the app at work. Job seekers (the home page): find a job, apply,
 * and the salon writes back. Salons (For salons, and the home page for a salon's account): a new
 * applicant, their profile, and a message to them.
 *
 * The phone is an illustration drawn to look like the app (D-45: its job card, tabs and colours),
 * so it's hidden from screen readers. Its people and the salon are made up: "Jess Demo" is the home
 * page's example profile (D-68), and Salon Studio 372 is our own company's name. The story plays
 * in a 16 second loop (`.app-demo` in styles.css) while the phone is on screen, from the start each
 * time it comes into view. With reduced motion, the first screen stays still.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { Logomark } from "@salonstaff/ui/logomark";
import {
  BatteryFull,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleUserRound,
  FileText,
  Inbox,
  MessagesSquare,
  Search,
  SendHorizontal,
  Signal,
  Star,
  Store,
  Users,
  Wifi,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import barberAtWork from "@/assets/home/barber-at-work.webp";
import facialTreatment from "@/assets/home/facial-treatment.webp";
import profilePhoto from "@/assets/home/profile-photo.webp";
import stylistAtBasin from "@/assets/home/stylist-at-basin.webp";
import { BrandLogo, VerifiedTick } from "./parts";
import { StoreBadges } from "./store-badges";

export type AppPromoSide = "seeker" | "salon";

const SALON = "Salon Studio 372";
const JOB = "Senior Colourist";
const MESSAGE = "Hi Jess! Loved your colour work. Are you free for a trial on Thursday?";

/** The title's second line is in italics. */
const WORDS: Record<AppPromoSide, { title: [string, string]; body: string }> = {
  seeker: {
    title: ["Find your", "perfect role"],
    body: "See new jobs near you, apply in a few taps and know the moment a salon replies. Free on iPhone and Android.",
  },
  salon: {
    title: ["Hire", "between clients"],
    body: "Know the moment someone applies, see their work and checks, and message them back. Free on iPhone and Android.",
  },
};

export function AppPromo({ side, className }: { side: AppPromoSide; className?: string }) {
  const words = WORDS[side];
  return (
    <div
      className={cn(
        "relative isolate overflow-clip rounded-[28px] bg-teal px-6 pt-10 pb-12 sm:px-12 sm:pt-14 lg:flex lg:items-center lg:gap-14 lg:px-16 lg:py-14",
        className,
      )}
    >
      <Logomark className="-left-[70px] -bottom-[110px] -z-10 absolute block h-[520px] w-auto text-white opacity-[0.08]" />
      <div className="lg:flex-1">
        <h2 className="max-w-[520px] font-display text-[48px] text-white leading-[0.95] tracking-[-1px] sm:text-[64px] lg:text-[72px] lg:tracking-[-1.5px]">
          {words.title[0]} <em className="block text-teal-light">{words.title[1]}</em>
        </h2>
        <p className="mt-5 max-w-[440px] text-[17px] text-white/80 leading-normal">{words.body}</p>
        <StoreBadges className="mt-8" />
      </div>
      <div className="mt-12 flex justify-center lg:mt-0 lg:flex-1">
        <Phone side={side} />
      </div>
    </div>
  );
}

/** Sets `data-play` on the phone while 40% of it is on screen; not with reduced motion. */
function usePlayWhenSeen() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const phone = ref.current;
    if (!phone || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) {
          delete phone.dataset.play;
          return;
        }
        // The screens to come are off to the side, where lazy photos wouldn't load till they slid in.
        for (const img of phone.querySelectorAll("img")) img.loading = "eager";
        phone.dataset.play = "";
      },
      { threshold: 0.4 },
    );
    seen.observe(phone);
    return () => seen.disconnect();
  }, []);
  return ref;
}

/** A phone, drawn: a dark frame round a 272 × 588 screen, with the island and a status bar. */
function Phone({ side }: { side: AppPromoSide }) {
  const ref = usePlayWhenSeen();
  return (
    <div
      ref={ref}
      aria-hidden
      className="app-demo w-[292px] shrink-0 max-[359px]:[zoom:0.85] select-none rounded-[50px] bg-stone-900 p-[10px] shadow-[0_30px_60px_rgba(0,0,0,0.35)] ring-1 ring-white/10"
    >
      <div className="relative h-[588px] overflow-clip rounded-[40px] bg-bone text-left text-stone-900">
        {side === "seeker" ? <SeekerStory /> : <SalonStory />}
        <StatusBar />
        <div className="demo-curtain pointer-events-none absolute inset-0 bg-bone opacity-0" />
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div className="absolute inset-x-0 top-0 flex h-11 items-center justify-between px-7 font-semibold text-[13px]">
      <span>9:41</span>
      <span className="-translate-x-1/2 absolute top-2.5 left-1/2 h-[25px] w-[84px] rounded-full bg-stone-900" />
      <span className="flex items-center gap-1">
        <Signal className="size-3.5" strokeWidth={2.6} />
        <Wifi className="size-3.5" strokeWidth={2.6} />
        <BatteryFull className="size-[18px]" strokeWidth={2} />
      </span>
    </div>
  );
}

/** A tap: a soft ring that appears and fades, `at` seconds into the story. */
function Tap({ at, className }: { at: number; className?: string }) {
  return (
    <span
      className={cn(
        "demo-tap pointer-events-none absolute size-10 rounded-full border-2 border-white bg-teal/35 opacity-0 shadow-[0_0_0_4px_rgba(31,78,87,0.25)]",
        className,
      )}
      style={{ "--at": `${at}s` } as CSSProperties}
    />
  );
}

function TabBar({ tabs, active }: { tabs: { label: string; icon: ReactNode }[]; active: number }) {
  return (
    <div className="absolute inset-x-0 bottom-0 flex h-[62px] justify-around border-hairline border-t bg-white/95 pt-2">
      {tabs.map((tab, index) => (
        <span
          key={tab.label}
          className={cn(
            "flex w-16 flex-col items-center gap-1 font-medium text-[10px] [&_svg]:size-5",
            index === active ? "text-teal" : "text-stone-500",
          )}
        >
          {tab.icon}
          {tab.label}
        </span>
      ))}
    </div>
  );
}

/** A notification as the phone shows it, sliding down from the top (`demo-notify`). */
function Notification({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="demo-notify -translate-y-[140%] absolute inset-x-2.5 top-[46px] z-20 flex gap-2.5 rounded-[18px] bg-white p-3 opacity-0 shadow-[0_10px_30px_rgba(28,25,23,0.18)]">
      <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[9px] bg-teal">
        <Logomark className="h-[22px] w-auto text-white" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between text-[10.5px] text-stone-500">
          <span className="font-semibold uppercase tracking-[0.3px]">Salon Staff</span>
          now
        </span>
        <span className="mt-0.5 block truncate font-semibold text-[12.5px] leading-tight">
          {title}
        </span>
        <span className="mt-0.5 line-clamp-3 text-[12px] text-stone-700 leading-snug">
          {children}
        </span>
      </span>
    </div>
  );
}

/** A pushed screen's top bar: back to where it came from. */
function BackBar({ to, children }: { to: string; children?: ReactNode }) {
  return (
    <div className="flex h-10 items-center gap-1 px-2 text-[14px] text-teal">
      <ChevronLeft className="size-6" strokeWidth={2.2} />
      <span className="shrink-0">{to}</span>
      {children}
    </div>
  );
}

// ---------- Job seekers ----------

const SEEKER_TABS = [
  { label: "Jobs", icon: <Briefcase /> },
  { label: "Applications", icon: <FileText /> },
  { label: "Inbox", icon: <Inbox /> },
  { label: "Profile", icon: <CircleUserRound /> },
];

const LIST_JOBS = [
  {
    salon: "Northside Barber Co.",
    title: "Barber",
    meta: "Brunswick, VIC · $32 an hour",
    type: "Part time",
    ago: "5h",
  },
  {
    salon: "Polished Nail Bar",
    title: "Nail Technician",
    meta: "Fortitude Valley, QLD · $30 an hour",
    type: "Casual",
    ago: "1d",
  },
];

/** Jobs → a featured job → Apply → applied, then the salon writes back. */
function SeekerStory() {
  return (
    <>
      <div className="demo-seek-list absolute inset-x-0 top-0 bottom-[62px] overflow-clip">
        {/* What scrolls goes under the status bar, as in the app. */}
        <div className="absolute inset-x-0 top-0 z-10 h-11 bg-bone" />
        <div className="demo-seek-scroll px-4 pt-[50px]">
          <p className="font-bold text-[28px] leading-8 tracking-[-0.5px]">Jobs</p>
          <p className="mt-2.5 flex h-9 items-center gap-2 rounded-xl bg-bone-muted px-3 text-[13px] text-stone-500">
            <Search className="size-4" />
            Search jobs
          </p>
          <p className="mt-2.5 flex gap-1.5">
            {["Role", "State", "Job type"].map((chip) => (
              <span
                key={chip}
                className="flex items-center gap-0.5 rounded-full border border-hairline bg-white py-1 pr-2 pl-2.5 font-semibold text-[11px] text-stone-700"
              >
                {chip}
                <ChevronDown className="size-3" />
              </span>
            ))}
          </p>
          <p className="mt-3.5 flex items-baseline gap-1.5">
            <span className="font-display text-[28px] leading-none">128</span>
            <span className="text-[12px] text-stone-600">jobs</span>
          </p>
          <div className="mt-2.5 flex flex-col gap-2.5">
            <DemoJobCard
              featured
              salon={SALON}
              title={JOB}
              meta="Surry Hills, NSW · $38–45 an hour"
              type="Full time"
              ago="2h"
            >
              <Tap at={3.2} className="top-[38%] left-[58%]" />
            </DemoJobCard>
            {LIST_JOBS.map((job) => (
              <DemoJobCard key={job.title} {...job} />
            ))}
          </div>
        </div>
      </div>

      <div className="demo-seek-job absolute inset-x-0 top-0 bottom-[62px] translate-x-full bg-bone pt-11 shadow-[-10px_0_30px_rgba(28,25,23,0.12)]">
        <BackBar to="Jobs" />
        <div className="px-4">
          <div className="mt-1 flex items-center gap-2.5">
            <BrandLogo name={SALON} logoUrl={null} size="md" className="bg-teal-soft text-teal" />
            <span>
              <span className="flex items-center gap-1 font-semibold text-[14px]">
                {SALON}
                <VerifiedTick className="size-[13px]" />
              </span>
              <span className="block text-[11.5px] text-stone-600">Surry Hills, NSW</span>
            </span>
          </div>
          <p className="mt-4 font-bold text-[22px] leading-tight tracking-[-0.3px]">{JOB}</p>
          <p className="mt-1 text-[12.5px] text-stone-600">Surry Hills, NSW · $38–45 an hour</p>
          <p className="mt-2.5 flex gap-1.5">
            {["Full time", "3+ years"].map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-bone-muted px-2.5 py-[3px] font-semibold text-[11px] text-stone-600"
              >
                {tag}
              </span>
            ))}
          </p>
          <p className="mt-5 font-semibold text-[13px]">About the role</p>
          <p className="mt-1.5 text-[12px] text-stone-600 leading-relaxed">
            Join our colour team in a bright, busy salon. Balayage, foils and colour corrections,
            with a regular book and education every month.
          </p>
        </div>
        <div className="absolute inset-x-4 bottom-3">
          <span className="relative flex h-11 items-center justify-center rounded-full bg-stone-900 font-semibold text-[15px] text-white">
            Apply
            <Tap at={6.6} className="-translate-y-1/2 top-1/2 left-[44%]" />
          </span>
        </div>
      </div>

      <TabBar tabs={SEEKER_TABS} active={0} />

      <div className="demo-seek-dim absolute inset-0 bg-stone-900/30 opacity-0" />
      <div className="demo-seek-sheet absolute inset-x-0 bottom-0 translate-y-full rounded-t-[24px] bg-white px-5 pt-6 pb-9 text-center shadow-[0_-10px_30px_rgba(28,25,23,0.12)]">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-green-100 text-green-700">
          <Check className="size-6" strokeWidth={2.6} />
        </span>
        <p className="mt-3 font-bold text-[18px]">Application sent</p>
        <p className="mx-auto mt-1 max-w-[210px] text-[12.5px] text-stone-600 leading-snug">
          Track it in Applications.
        </p>
        <span className="mt-5 flex h-11 items-center justify-center rounded-full bg-stone-900 font-semibold text-[15px] text-white">
          Done
        </span>
      </div>

      <Notification title={SALON}>{MESSAGE}</Notification>
    </>
  );
}

function DemoJobCard({
  featured = false,
  salon,
  title,
  meta,
  type,
  ago,
  children,
}: {
  featured?: boolean;
  salon: string;
  title: string;
  meta: string;
  type: string;
  ago: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative rounded-2xl px-3.5 py-3",
        featured ? "bg-teal-soft" : "bg-white shadow-[0_2px_12px_rgba(28,25,23,0.06)]",
      )}
    >
      <p className="flex items-center gap-2 text-[11px] text-stone-600">
        <BrandLogo
          name={salon}
          logoUrl={null}
          className={cn("size-5 rounded-md text-[8px]", featured && "bg-white")}
        />
        <span className="truncate">{salon}</span>
        {featured && <VerifiedTick className="size-3" />}
        {featured && (
          <span className="ml-auto flex items-center gap-0.5 font-semibold text-teal">
            <Star className="size-3 fill-current" />
            Featured
          </span>
        )}
      </p>
      <p className="mt-1.5 font-semibold text-[15px] leading-tight">{title}</p>
      <p className="mt-0.5 truncate text-[11.5px] text-stone-600">{meta}</p>
      <p className="mt-2 flex items-center justify-between">
        <span
          className={cn(
            "rounded-full px-2 py-[2px] font-semibold text-[10.5px] text-stone-600",
            featured ? "bg-white" : "bg-bone-muted",
          )}
        >
          {type}
        </span>
        <span className="text-[10.5px] text-stone-500">{ago}</span>
      </p>
      {children}
    </div>
  );
}

// ---------- Salons ----------

const SALON_TABS = [
  { label: "Jobs", icon: <Briefcase /> },
  { label: "Applicants", icon: <Users /> },
  { label: "Messages", icon: <MessagesSquare /> },
  { label: "Account", icon: <Store /> },
];

const OTHER_APPLICANTS = [
  { name: "Ruby Tran", initials: "RT", line: "Stylist · Redfern", when: "Applied 3h ago" },
  { name: "Kai Morgan", initials: "KM", line: "Colourist · Glebe", when: "Applied yesterday" },
];

/** A new applicant → their profile → Message → the conversation. */
function SalonStory() {
  return (
    <>
      <div className="demo-sal-list absolute inset-x-0 top-0 bottom-[62px] overflow-clip px-4 pt-[50px]">
        <p className="font-bold text-[28px] leading-8 tracking-[-0.5px]">Applicants</p>
        <p className="mt-2.5 flex gap-1.5">
          {[JOB, "All statuses"].map((chip) => (
            <span
              key={chip}
              className="flex items-center gap-0.5 rounded-full border border-hairline bg-white py-1 pr-2 pl-2.5 font-semibold text-[11px] text-stone-700"
            >
              {chip}
              <ChevronDown className="size-3" />
            </span>
          ))}
        </p>
        <div className="mt-3.5 flex flex-col overflow-clip rounded-2xl bg-white shadow-[0_2px_12px_rgba(28,25,23,0.06)]">
          <div className="demo-sal-new relative flex h-16 items-center gap-3 border-hairline border-b px-3.5">
            <img
              src={profilePhoto}
              alt=""
              width={80}
              height={80}
              loading="lazy"
              decoding="async"
              className="size-10 shrink-0 rounded-full object-cover"
            />
            <ApplicantText name="Jess Demo" line="Colourist · Surry Hills" when="Just now" fresh />
            <Tap at={3.9} className="top-3 left-[46%]" />
          </div>
          {OTHER_APPLICANTS.map((person, index) => (
            <div
              key={person.name}
              className={cn(
                "flex h-16 items-center gap-3 px-3.5",
                index === 0 && "border-hairline border-b",
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bone-muted font-semibold text-[12px] text-stone-600">
                {person.initials}
              </span>
              <ApplicantText name={person.name} line={person.line} when={person.when} />
            </div>
          ))}
        </div>
      </div>

      <div className="demo-sal-profile absolute inset-x-0 top-0 bottom-[62px] translate-x-full bg-bone pt-11 shadow-[-10px_0_30px_rgba(28,25,23,0.12)]">
        <BackBar to="Applicants" />
        <div className="px-4 text-center">
          <span className="mx-auto mt-1 block size-[78px] rounded-full border-2 border-green-700 p-[3px]">
            <img
              src={profilePhoto}
              alt=""
              width={156}
              height={156}
              loading="lazy"
              decoding="async"
              className="size-full rounded-full object-cover"
            />
          </span>
          <p className="mt-2.5 font-display text-[28px] leading-none">Jess Demo</p>
          <p className="mt-1 text-[12px] text-stone-600">Colourist · Surry Hills · 6 years</p>
          <p className="mt-3 flex flex-wrap justify-center gap-1.5">
            {["Mobile", "Email", "Right to work", "Qualification"].map((badge) => (
              <span
                key={badge}
                className="flex items-center gap-1 rounded-full bg-teal-soft px-2 py-[3px] font-semibold text-[10.5px] text-teal"
              >
                <Check className="size-3" strokeWidth={3} />
                {badge}
              </span>
            ))}
          </p>
          <div className="mt-3.5 rounded-xl bg-white px-3 py-2.5 text-left shadow-[0_2px_12px_rgba(28,25,23,0.06)]">
            <p className="flex items-baseline justify-between text-[11.5px] text-stone-600">
              Verification score
              <span>
                <span className="font-display text-[20px] text-stone-900 leading-none">70</span>
                /100
              </span>
            </p>
            <span className="mt-1.5 block h-1.5 overflow-clip rounded-full bg-bone-muted">
              <span className="block h-full w-[70%] rounded-full bg-teal" />
            </span>
          </div>
          <p className="mt-3.5 text-left font-semibold text-[13px]">Portfolio</p>
          <p className="mt-1.5 grid grid-cols-3 gap-1.5">
            {[stylistAtBasin, facialTreatment, barberAtWork].map((src) => (
              <img
                key={src}
                src={src}
                alt=""
                width={160}
                height={160}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full rounded-lg object-cover"
              />
            ))}
          </p>
        </div>
        <div className="absolute inset-x-4 bottom-3 flex gap-2">
          <span className="relative flex h-11 flex-1 items-center justify-center rounded-full bg-stone-900 font-semibold text-[14px] text-white">
            Message
            <Tap at={7.4} className="-translate-y-1/2 top-1/2 left-[40%]" />
          </span>
          <span className="flex h-11 flex-1 items-center justify-center rounded-full border border-stone-300 bg-white font-semibold text-[14px]">
            Show number
          </span>
        </div>
      </div>

      <div className="demo-sal-chat absolute inset-x-0 top-0 bottom-[62px] flex translate-x-full flex-col bg-bone pt-11 shadow-[-10px_0_30px_rgba(28,25,23,0.12)]">
        <BackBar to="">
          <img
            src={profilePhoto}
            alt=""
            width={56}
            height={56}
            loading="lazy"
            decoding="async"
            className="ml-1 size-7 rounded-full object-cover"
          />
          <span className="ml-1.5 leading-tight">
            <span className="block font-semibold text-[13px] text-stone-900">Jess Demo</span>
            <span className="block text-[10.5px] text-stone-500">{JOB}</span>
          </span>
        </BackBar>
        <div className="flex flex-1 flex-col gap-2 border-hairline border-t px-3.5 pt-3">
          <p className="text-center text-[10.5px] text-stone-500">Applied for {JOB} · Today</p>
          <p className="demo-sal-msg1 ml-auto max-w-[78%] rounded-[18px] rounded-br-md bg-teal px-3 py-2 text-[12.5px] text-white leading-snug opacity-0">
            {MESSAGE}
          </p>
          {/* Jess typing, then her reply in the same place. */}
          <div className="grid items-start">
            <p className="demo-sal-typing col-start-1 row-start-1 flex w-fit gap-1 rounded-[18px] rounded-bl-md bg-white px-3 py-3 opacity-0 shadow-[0_1px_4px_rgba(28,25,23,0.08)]">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="demo-dot size-1.5 rounded-full bg-stone-400"
                  style={{ animationDelay: `${dot * 0.15}s` }}
                />
              ))}
            </p>
            <p className="demo-sal-msg2 col-start-1 row-start-1 max-w-[78%] rounded-[18px] rounded-bl-md bg-white px-3 py-2 text-[12.5px] leading-snug opacity-0 shadow-[0_1px_4px_rgba(28,25,23,0.08)]">
              Yes, I'd love to! What time suits?
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 pt-1 pb-2.5">
          <span className="flex h-9 flex-1 items-center rounded-full border border-hairline bg-white px-3.5 text-[12.5px] text-stone-400">
            Message
          </span>
          <span className="flex size-9 items-center justify-center rounded-full bg-teal text-white">
            <SendHorizontal className="size-4" />
          </span>
        </div>
      </div>

      <TabBar tabs={SALON_TABS} active={1} />

      <Notification title={`New applicant: ${JOB}`}>
        Jess Demo applied for "{JOB}" at {SALON}. Have a look at their profile and get in touch.
      </Notification>
    </>
  );
}

function ApplicantText({
  name,
  line,
  when,
  fresh = false,
}: {
  name: string;
  line: string;
  when: string;
  fresh?: boolean;
}) {
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-1.5">
        <span className="truncate font-semibold text-[13.5px]">{name}</span>
        {fresh && (
          <span className="rounded-full bg-teal px-1.5 py-px font-semibold text-[9.5px] text-white">
            New
          </span>
        )}
      </span>
      <span className="block truncate text-[11.5px] text-stone-600">{line}</span>
      <span className="block text-[10.5px] text-stone-500">{when}</span>
    </span>
  );
}
