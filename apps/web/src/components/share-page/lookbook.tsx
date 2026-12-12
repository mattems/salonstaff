/**
 * Lookbook (D-60): their best work up front on a dark ground beside a very large name, then a
 * classic résumé, a label on the left of each part, and a dark footer to close it.
 */
import { cn } from "@salonstaff/ui/lib/utils";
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
  WeekDots,
  whenOf,
} from "./parts";

const DARK_CHIP =
  "inline-flex h-9 items-center gap-2 rounded-full border border-night-line bg-night-raised px-3.5";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-hairline border-b py-9 last:border-b-0 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8 md:py-10">
      <h2 className="pt-1 font-bold text-stone-600 text-xs uppercase tracking-[0.08em]">{label}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** The first photos beside the name: one tall and two stacked, or fewer as they have them. */
const HERO_PHOTOS = 3;

export function Lookbook({ shared, me }: StyleProps) {
  const { profile: p, name, experience, education, portfolio, endorsements } = shared;
  const facts = factsOf(p);
  const checks = useChecks(shared);
  const verified = shared.verification.level >= 2;
  const hero = portfolio.slice(0, HERO_PHOTOS);
  const rest = portfolio.slice(HERO_PHOTOS);
  const overline = [p.roles[0] && roleLabel(p.roles[0]), facts.place].filter(Boolean).join(" · ");
  const when = [facts.days, facts.startsLater ? `from ${facts.start}` : "start now"]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-h-screen bg-bone text-stone-900">
      <Portfolio
        shared={shared}
        render={(open) => (
          <>
            <div className="bg-night text-night-text">
              <TopBar me={me} tone="dark" />
              <section
                className={cn(
                  "mx-auto flex max-w-6xl flex-col gap-10 px-6 pt-4 pb-16 sm:pb-20 lg:flex-row lg:items-center lg:gap-12",
                  hero.length === 0 && "lg:block",
                )}
              >
                <div className="min-w-0 flex-1">
                  <Photo
                    shared={shared}
                    className="size-20 text-3xl ring-1 ring-night-line ring-offset-4 ring-offset-night sm:size-24"
                  />
                  <p className="mt-7 font-bold text-teal-light text-xs uppercase tracking-[0.1em]">
                    {overline}
                  </p>
                  <div className="mt-2 flex items-end gap-3">
                    <h1 className="font-display text-7xl leading-[0.9] tracking-tight sm:text-8xl lg:text-[136px]">
                      {name}
                    </h1>
                    {verified && (
                      <VerifiedSeal tone="dark" className="mb-2 size-7 sm:mb-3 sm:size-9" />
                    )}
                  </div>
                  {p.headline && (
                    <p className="mt-6 max-w-lg text-pretty text-lg text-night-soft sm:text-[22px] sm:leading-snug">
                      {p.headline}
                    </p>
                  )}
                  <div className="mt-6 flex flex-wrap gap-2 text-sm">
                    {p.openToWork && (
                      <span className={DARK_CHIP}>
                        <span className="size-2 rounded-full bg-green-400" aria-hidden />
                        Open to work
                      </span>
                    )}
                    {when && <span className={DARK_CHIP}>{when}</span>}
                    {socials(p).map((s) => (
                      <a
                        key={s.site}
                        href={s.href}
                        target="_blank"
                        rel="noreferrer nofollow"
                        aria-label={`${s.site} ${s.label}`}
                        className={cn(DARK_CHIP, "hover:border-night-text")}
                      >
                        {s.label}
                      </a>
                    ))}
                  </div>
                  <div className="mt-8 hidden gap-2.5 md:flex">
                    <ContactButton shared={shared} me={me} tone="dark" />
                    <ShareButton shared={shared} tone="dark" />
                  </div>
                </div>
                {hero.length > 0 && (
                  <div
                    className={cn(
                      "grid min-w-0 flex-1 gap-2.5 sm:gap-3",
                      hero.length === 1 && "auto-rows-[420px] sm:auto-rows-[480px]",
                      hero.length === 2 && "auto-rows-[300px] grid-cols-2 sm:auto-rows-[420px]",
                      hero.length === 3 && "auto-rows-[160px] grid-cols-2 sm:auto-rows-[240px]",
                    )}
                  >
                    {hero.map((item, i) => (
                      <Tile
                        key={item.id}
                        shared={shared}
                        index={i}
                        onOpen={open}
                        className={cn(
                          "h-full rounded-[20px] bg-night-muted",
                          hero.length === 3 && i === 0 && "row-span-2",
                        )}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>

            <main className="mx-auto max-w-5xl px-6 pt-4 pb-20">
              {(p.about || p.roles.length > 0) && (
                <Row label="Profile">
                  {p.about && (
                    <p className="whitespace-pre-line text-[17px] leading-[1.65] sm:text-xl sm:leading-[1.6]">
                      {p.about}
                    </p>
                  )}
                  <p className="mt-3.5 text-[15px] text-stone-600">
                    {[
                      ...p.roles.map(roleLabel),
                      facts.experience,
                      facts.work,
                      facts.travel && `Travels up to ${facts.travel}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </Row>
              )}

              {experience.length > 0 && (
                <Row label="Experience">
                  <ol className="space-y-7">
                    {experience.map((item) => (
                      <li key={item.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <p className="font-semibold text-lg sm:text-[19px]">
                            {item.title}, {item.salonName}
                          </p>
                          <p className="text-sm text-stone-600">{whenOf(item)}</p>
                        </div>
                        <p className="text-[15px] text-stone-600">
                          {[item.location, howLongOf(item)].filter(Boolean).join(" · ")}
                        </p>
                        {item.description && (
                          <p className="mt-2 whitespace-pre-line">{item.description}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </Row>
              )}

              {rest.length > 0 && (
                <Row label="More work">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {rest.map((item, i) => (
                      <Tile
                        key={item.id}
                        shared={shared}
                        index={i + HERO_PHOTOS}
                        onOpen={open}
                        className="aspect-square rounded-xl"
                      />
                    ))}
                  </div>
                </Row>
              )}

              {endorsements.length > 0 && (
                <Row label="References">
                  <div className={cn("grid gap-9", endorsements.length > 1 && "md:grid-cols-2")}>
                    {endorsements.map((e) => (
                      <figure key={e.id}>
                        <blockquote className="whitespace-pre-line font-display text-[26px] italic leading-[1.25]">
                          “{e.body}”
                        </blockquote>
                        <figcaption className="mt-3.5 space-y-2 text-sm">
                          <p>
                            <strong className="font-semibold">{e.refereeName}</strong>
                            {refereeLine(e) && (
                              <span className="text-stone-600"> · {refereeLine(e)}</span>
                            )}
                          </p>
                          <OnSalonStaff e={e} />
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </Row>
              )}

              {(p.specialties.length > 0 || p.brands.length > 0) && (
                <Row label="Skills">
                  {p.specialties.length > 0 && (
                    <p className="text-lg leading-relaxed">{p.specialties.join(" · ")}</p>
                  )}
                  {p.brands.length > 0 && (
                    <p className="mt-2 text-[15px] text-stone-600">{p.brands.join(", ")}</p>
                  )}
                </Row>
              )}

              {education.length > 0 && (
                <Row label="Qualifications">
                  <ul className="space-y-3.5">
                    {education.map((item) => (
                      <li key={item.id}>
                        <p className="flex items-center gap-2 font-semibold text-[17px]">
                          {item.qualification}
                          {item.verification?.status === "verified" && <Tick />}
                        </p>
                        <p className="text-sm text-stone-600">
                          {[
                            item.institution,
                            item.year,
                            item.verification?.status === "verified" && "Verified by Salon Staff",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Row>
              )}

              {p.availableDays.length > 0 && (
                <Row label="Availability">
                  <WeekDots days={p.availableDays} />
                  <p className="mt-3.5 text-[15px] text-stone-600">
                    {[facts.work, facts.startsLater ? `Can start ${facts.start}` : "Can start now"]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </Row>
              )}

              {checks.length > 0 && (
                <Row label="Verified">
                  <ul className="flex flex-wrap gap-x-6 gap-y-2 font-medium">
                    {checks.map((check) => (
                      <li key={check.label} className="flex items-center gap-2">
                        <Tick className="size-[18px]" />
                        {check.label}
                        {check.detail && (
                          <span className="font-normal text-sm text-stone-600">
                            ({check.detail})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 text-sm text-stone-600">{CHECKS_NOTE}</p>
                </Row>
              )}
            </main>
          </>
        )}
      />

      <ShareFooter shared={shared} me={me} tone="dark" />
      <PhoneBar shared={shared} me={me} tone="dark" />
    </div>
  );
}
