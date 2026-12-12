/**
 * Profile card (D-60): who they are in a card that stays beside the work on a wide screen, the
 * rest in cards to scan. The most like the app, and the quickest for a salon to read.
 */
import { WEEKDAYS } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { AtSign, CalendarDays, Clock, MapPin, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { roleLabel } from "@/lib/format";
import {
  CHECKS_NOTE,
  ContactButton,
  factsOf,
  howLongOf,
  OnSalonStaff,
  PhoneBar,
  Photo,
  Portfolio,
  refereeLine,
  ShareButton,
  ShareFooter,
  type StyleProps,
  socials,
  Tick,
  Tile,
  TopBar,
  useChecks,
  VerifiedSeal,
  whenOf,
} from "./parts";

function Panel({
  title,
  aside,
  children,
}: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-hairline bg-white p-5 sm:p-7">
      {title && (
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="font-bold text-lg sm:text-xl">{title}</h2>
          {aside && <span className="text-sm text-stone-600">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** "WA" for Willow & Ash Hair: a stand-in for a salon's logo. */
const monogram = (name: string) =>
  name
    .replace(/&/g, " ")
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export function Card({ shared, me }: StyleProps) {
  const { profile: p, name, experience, education, portfolio, endorsements } = shared;
  const facts = factsOf(p);
  const checks = useChecks(shared);
  const verified = shared.verification.level >= 2;
  const lines = [
    { icon: MapPin, text: facts.travel ? `${facts.place} · travels ${facts.travel}` : facts.place },
    { icon: Clock, text: facts.experience },
    {
      icon: CalendarDays,
      text: [facts.work, facts.startsLater ? `from ${facts.start}` : "can start now"]
        .filter(Boolean)
        .join(" · "),
    },
  ];

  return (
    <div className="min-h-screen bg-bone text-stone-900">
      <TopBar me={me} />
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-3 pb-16 sm:px-6 lg:flex-row lg:items-start lg:gap-10">
        <aside className="rounded-3xl border border-hairline bg-white p-6 sm:p-8 lg:sticky lg:top-6 lg:w-[380px] lg:shrink-0">
          <Photo shared={shared} className="size-24 text-4xl sm:size-30 sm:text-5xl" />
          <div className="mt-5 flex items-center gap-2.5">
            <h1 className="font-display text-5xl leading-none tracking-tight sm:text-[56px]">
              {name}
            </h1>
            {verified && <VerifiedSeal className="size-6 sm:size-7" />}
          </div>
          {p.headline && (
            <p className="mt-3 text-[17px] text-stone-600 leading-snug">{p.headline}</p>
          )}
          {p.openToWork && (
            <span className="mt-4 inline-flex h-8 items-center gap-2 rounded-full bg-green-100 px-3 font-semibold text-[13px] text-green-700">
              <span className="size-2 rounded-full bg-green-700" aria-hidden />
              Open to work
            </span>
          )}
          <ul className="mt-6 space-y-3 text-[15px]">
            {lines.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <Icon className="size-[18px] shrink-0 text-teal" aria-hidden />
                {text}
              </li>
            ))}
            {socials(p).map((s) => (
              <li key={s.site}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer nofollow"
                  className="flex items-center gap-3 hover:underline"
                >
                  <AtSign className="size-[18px] shrink-0 text-teal" aria-hidden />
                  {s.site} {s.label}
                </a>
              </li>
            ))}
          </ul>
          {p.availableDays.length > 0 && (
            <ul className="mt-5 grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => {
                const on = p.availableDays.includes(day.value);
                return (
                  <li
                    key={day.value}
                    className={cn(
                      "rounded-lg py-2 text-center text-xs",
                      on ? "bg-stone-900 font-semibold text-bone" : "bg-bone-muted text-stone-600",
                    )}
                  >
                    {day.label}
                    <span className="sr-only">{on ? ": available" : ": not available"}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-6 hidden flex-col gap-2 md:flex">
            <ContactButton shared={shared} me={me} className="w-full" />
            <ShareButton shared={shared} size="md" className="w-full border-hairline" />
          </div>
          {checks.length > 0 && (
            <div className="mt-5 flex gap-3 rounded-2xl bg-teal-tint p-4 text-[13px] leading-snug">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden />
              <p>
                <strong className="font-semibold text-teal">Verified by Salon Staff</strong>
                <br />
                <span className="text-stone-600">
                  {checks
                    .map((c) => c.label.toLowerCase())
                    .join(", ")
                    .replace(/^./, (c) => c.toUpperCase())
                    .replace(/, ([^,]*)$/, " and $1")}{" "}
                  checked
                </span>
              </p>
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
          {portfolio.length > 0 && (
            <Panel
              title="Portfolio"
              aside={`${portfolio.length} photo${portfolio.length === 1 ? "" : "s"}`}
            >
              <Portfolio
                shared={shared}
                render={(open) => (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
                    {portfolio.map((item, i) => (
                      <Tile
                        key={item.id}
                        shared={shared}
                        index={i}
                        onOpen={open}
                        className="aspect-[4/5] rounded-xl"
                      />
                    ))}
                  </div>
                )}
              />
            </Panel>
          )}

          {p.about && (
            <Panel title="About">
              <p className="whitespace-pre-line text-[17px] leading-[1.65]">{p.about}</p>
            </Panel>
          )}

          {endorsements.length > 0 && (
            <div className={cn("grid gap-4 sm:gap-5", endorsements.length > 1 && "md:grid-cols-2")}>
              {endorsements.map((e) => (
                <figure
                  key={e.id}
                  className="rounded-3xl border border-hairline bg-white p-5 sm:p-7"
                >
                  <span
                    aria-hidden
                    className="block h-7 font-display text-6xl text-teal leading-[0.9]"
                  >
                    “
                  </span>
                  <blockquote className="whitespace-pre-line text-[17px] leading-relaxed">
                    {e.body}
                  </blockquote>
                  <figcaption className="mt-4 space-y-1 text-sm">
                    <p className="font-semibold">{e.refereeName}</p>
                    {refereeLine(e) && <p className="text-stone-600">{refereeLine(e)}</p>}
                    <OnSalonStaff e={e} />
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {experience.length > 0 && (
            <Panel title="Experience">
              <ol>
                {experience.map((item) => (
                  <li
                    key={item.id}
                    className="flex gap-4 border-hairline border-b py-4 first:pt-0 last:border-b-0 last:pb-0"
                  >
                    <span
                      aria-hidden
                      className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-bone-muted font-bold text-[15px] text-stone-600"
                    >
                      {monogram(item.salonName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="font-semibold text-[17px]">{item.title}</p>
                        <p className="text-sm text-stone-600">{whenOf(item)}</p>
                      </div>
                      <p className="text-[15px] text-stone-600">
                        {[item.salonName, item.location, howLongOf(item)]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {item.description && (
                        <p className="mt-2 whitespace-pre-line text-[15px]">{item.description}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          {(p.roles.length > 0 || p.specialties.length > 0 || education.length > 0) && (
            <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
              {(p.roles.length > 0 || p.specialties.length > 0) && (
                <Panel title="Skills">
                  <div className="flex flex-wrap gap-1.5 text-sm">
                    {p.roles.map((role) => (
                      <span key={role} className="rounded-full bg-stone-900 px-3 py-1.5 text-bone">
                        {roleLabel(role)}
                      </span>
                    ))}
                    {p.specialties.map((item) => (
                      <span key={item} className="rounded-full bg-bone-muted px-3 py-1.5">
                        {item}
                      </span>
                    ))}
                  </div>
                  {p.brands.length > 0 && (
                    <p className="mt-4 text-sm text-stone-600">Brands: {p.brands.join(", ")}</p>
                  )}
                </Panel>
              )}
              {education.length > 0 && (
                <Panel title="Qualifications">
                  <ul>
                    {education.map((item) => (
                      <li
                        key={item.id}
                        className="border-hairline border-b py-2.5 first:pt-0 last:border-b-0 last:pb-0"
                      >
                        <p className="flex items-center gap-2 font-semibold text-[15px]">
                          {item.qualification}
                          {item.verification?.status === "verified" && <Tick />}
                        </p>
                        {(item.institution || item.year) && (
                          <p className="text-sm text-stone-600">
                            {[item.institution, item.year].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          )}

          {checks.length > 0 && (
            <Panel title="Verified">
              <ul className="space-y-2">
                {checks.map((check) => (
                  <li key={check.label} className="flex flex-wrap items-center gap-x-2 text-[15px]">
                    <Tick />
                    <span className="font-semibold">{check.label}</span>
                    {check.detail && <span className="text-stone-600">· {check.detail}</span>}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-stone-600 text-xs">{CHECKS_NOTE}</p>
            </Panel>
          )}
        </div>
      </main>

      <div className="border-hairline border-t bg-white pt-12">
        <ShareFooter shared={shared} me={me} />
      </div>
      <PhoneBar shared={shared} me={me} />
    </div>
  );
}
