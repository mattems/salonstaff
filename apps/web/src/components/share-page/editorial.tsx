/**
 * Editorial (D-60, the default): one centred column, like a magazine profile. The photo and name
 * large at the top, a strip of big numbers, the work as a masonry of photos, then their story,
 * experience, references in the serif, and what's been checked.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { roleLabel } from "@/lib/format";
import {
  CHECKS_NOTE,
  ContactButton,
  factsOf,
  howLongOf,
  OnSalonStaff,
  offersContact,
  PhoneBar,
  Photo,
  Portfolio,
  refereeLine,
  ShareButton,
  ShareFooter,
  type StyleProps,
  socials,
  statsOf,
  Tick,
  Tile,
  TopBar,
  useChecks,
  VerifiedSeal,
  WeekDots,
  whenOf,
} from "./parts";

const CHIP =
  "inline-flex h-9 items-center gap-2 rounded-full border border-hairline bg-white px-3.5";

function Heading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={cn("font-display text-[40px] leading-none sm:text-5xl", className)}>
      {children}
    </h2>
  );
}

export function Editorial({ shared, me }: StyleProps) {
  const { profile: p, name, experience, education, portfolio, endorsements } = shared;
  const facts = factsOf(p);
  const stats = statsOf(p);
  const checks = useChecks(shared);
  const verified = shared.verification.level >= 2;
  const [first, ...more] = endorsements;
  const hasAvailability = facts.days || facts.work || facts.travel || facts.startsLater;

  return (
    <div className="min-h-screen bg-bone text-stone-900">
      <TopBar me={me} />
      <main>
        <section className="mx-auto flex max-w-3xl flex-col items-center px-6 pt-4 pb-12 text-center sm:pt-8">
          <Photo
            shared={shared}
            className="size-32 text-5xl ring-1 ring-hairline ring-offset-[6px] ring-offset-bone sm:size-40 sm:text-6xl"
          />
          <div className="mt-8 flex items-center gap-3">
            <h1 className="font-display text-6xl leading-[0.95] tracking-tight sm:text-8xl">
              {name}
            </h1>
            {verified && <VerifiedSeal className="size-7 sm:size-9" />}
          </div>
          {p.headline && (
            <p className="mt-5 max-w-xl text-pretty text-lg text-stone-600 sm:text-[22px] sm:leading-snug">
              {p.headline}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
            {p.openToWork && (
              <span className={CHIP}>
                <span className="size-2 rounded-full bg-green-700" aria-hidden />
                Open to work
              </span>
            )}
            <span className={CHIP}>{facts.place}</span>
            {socials(p).map((s) => (
              <a
                key={s.site}
                href={s.href}
                target="_blank"
                rel="noreferrer nofollow"
                aria-label={`${s.site} ${s.label}`}
                className={cn(CHIP, "hover:border-stone-900")}
              >
                {s.label}
              </a>
            ))}
          </div>
          <div className="mt-8 hidden gap-2.5 md:flex">
            <ContactButton shared={shared} me={me} />
            <ShareButton shared={shared} />
          </div>
          {verified && (
            <p className="mt-5 text-[13px] text-stone-600">
              ID and right to work checked by Salon Staff
            </p>
          )}
        </section>

        {stats.length > 0 && (
          <section aria-label="At a glance" className="mx-auto max-w-4xl px-6">
            <dl
              className="grid border-hairline border-y sm:grid-cols-[repeat(var(--n),minmax(0,1fr))] grid-cols-2"
              style={{ "--n": stats.length } as CSSProperties}
            >
              {stats.map((stat, i) => (
                <div
                  key={stat.label}
                  className={cn(
                    "flex flex-col-reverse items-center px-3 py-5 text-center sm:py-6",
                    i % 2 === 1 && "border-hairline border-l",
                    i >= 2 && "border-hairline border-t sm:border-t-0",
                    i > 0 && "sm:border-hairline sm:border-l",
                  )}
                >
                  <dt className="mt-1.5 text-sm text-stone-600">{stat.label}</dt>
                  <dd className="font-display text-4xl leading-none sm:text-[44px]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {portfolio.length > 0 && (
          <section className="mx-auto max-w-5xl px-4 pt-16 sm:px-6 sm:pt-24">
            <div className="mb-6 flex items-baseline justify-between px-2 sm:px-0">
              <Heading>The work</Heading>
              <span className="text-sm text-stone-600">
                {portfolio.length} photo{portfolio.length === 1 ? "" : "s"}
              </span>
            </div>
            <Portfolio
              shared={shared}
              render={(open) => (
                <div className="columns-2 gap-2 sm:gap-3 md:columns-3">
                  {portfolio.map((item, i) => (
                    <div key={item.id} className="mb-2 break-inside-avoid sm:mb-3">
                      <Tile shared={shared} index={i} onOpen={open} natural />
                    </div>
                  ))}
                </div>
              )}
            />
          </section>
        )}

        {(p.about || p.roles.length > 0 || p.specialties.length > 0) && (
          <section className="mx-auto max-w-[720px] px-6 pt-16 sm:pt-24">
            <Heading className="mb-5">About {p.firstName}</Heading>
            {p.about && (
              <p className="whitespace-pre-line text-[17px] leading-[1.65] sm:text-[19px]">
                {p.about}
              </p>
            )}
            <div className="mt-7 flex flex-wrap gap-2 text-sm">
              {p.roles.map((role) => (
                <span
                  key={role}
                  className="rounded-full bg-stone-900 px-3.5 py-2 font-medium text-bone"
                >
                  {roleLabel(role)}
                </span>
              ))}
              {p.specialties.map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-hairline bg-white px-3.5 py-2"
                >
                  {item}
                </span>
              ))}
            </div>
            {p.brands.length > 0 && (
              <p className="mt-4 text-sm text-stone-600">Works with {p.brands.join(", ")}</p>
            )}
          </section>
        )}

        {experience.length > 0 && (
          <section className="mx-auto max-w-[720px] px-6 pt-16 sm:pt-24">
            <Heading className="mb-3">Experience</Heading>
            <ol>
              {experience.map((item) => (
                <li
                  key={item.id}
                  className="grid gap-1 border-hairline border-b py-6 last:border-b-0 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-6"
                >
                  <p className="text-sm text-stone-600">
                    {whenOf(item)}
                    <span className="sm:block">
                      <span className="sm:hidden"> · </span>
                      {howLongOf(item)}
                    </span>
                  </p>
                  <div>
                    <p className="font-semibold text-lg">{item.title}</p>
                    <p className="text-[15px] text-stone-600">
                      {[item.salonName, item.location].filter(Boolean).join(" · ")}
                    </p>
                    {item.description && (
                      <p className="mt-2.5 whitespace-pre-line">{item.description}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {first && (
          <section className="mt-16 border-hairline border-y bg-white sm:mt-24">
            <figure className="mx-auto max-w-[820px] px-6 py-16 text-center sm:py-22">
              <blockquote className="whitespace-pre-line text-balance font-display text-[28px] italic leading-[1.2] sm:text-[40px]">
                “{first.body}”
              </blockquote>
              <figcaption className="mt-7 text-[15px]">
                <strong className="font-semibold">{first.refereeName}</strong>
                {refereeLine(first) && (
                  <span className="text-stone-600"> · {refereeLine(first)}</span>
                )}
                <span className="ml-2.5 align-middle">
                  <OnSalonStaff e={first} />
                </span>
              </figcaption>
              {more.map((e) => (
                <div key={e.id} className="mx-auto mt-12 max-w-xl">
                  <p className="whitespace-pre-line text-[17px] leading-relaxed">“{e.body}”</p>
                  <p className="mt-2.5 text-sm text-stone-600">
                    <strong className="font-semibold text-stone-900">{e.refereeName}</strong>
                    {refereeLine(e) && ` · ${refereeLine(e)}`}
                  </p>
                </div>
              ))}
            </figure>
          </section>
        )}

        {(education.length > 0 || hasAvailability || checks.length > 0) && (
          <section className="mx-auto grid max-w-4xl gap-12 px-6 pt-16 sm:grid-cols-2 sm:pt-24 lg:grid-cols-3">
            {education.length > 0 && (
              <div>
                <Heading className="mb-3 text-[32px] sm:text-4xl">Qualifications</Heading>
                <ul>
                  {education.map((item) => (
                    <li key={item.id} className="border-hairline border-b py-3.5 last:border-b-0">
                      <p className="flex items-center gap-2 font-semibold">
                        {item.qualification}
                        {item.verification?.status === "verified" && <Tick />}
                      </p>
                      <p className="text-sm text-stone-600">
                        {[
                          item.institution,
                          item.year,
                          item.verification?.status === "verified" && "Verified",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {hasAvailability && (
              <div>
                <Heading className="mb-4 text-[32px] sm:text-4xl">Availability</Heading>
                {p.availableDays.length > 0 && <WeekDots days={p.availableDays} />}
                <p className="mt-4 text-[15px] leading-[1.8]">
                  {facts.work && (
                    <>
                      {facts.work}
                      <br />
                    </>
                  )}
                  Can start {facts.startsLater ? facts.start : "now"}
                  {facts.travel && (
                    <>
                      <br />
                      Travels up to {facts.travel}
                    </>
                  )}
                </p>
              </div>
            )}
            {checks.length > 0 && (
              <div>
                <Heading className="mb-3 text-[32px] sm:text-4xl">Verified</Heading>
                <ul>
                  {checks.map((check) => (
                    <li
                      key={check.label}
                      className="border-hairline border-b py-3.5 last:border-b-0"
                    >
                      <p className="flex items-center gap-2 font-semibold">
                        <Tick />
                        {check.label}
                      </p>
                      {check.detail && <p className="text-sm text-stone-600">{check.detail}</p>}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-stone-600 text-xs">{CHECKS_NOTE}</p>
              </div>
            )}
          </section>
        )}

        {offersContact({ shared, me }) ? (
          <section className="mx-auto max-w-[720px] px-6 py-20 text-center sm:py-24">
            <Heading className="text-5xl sm:text-[56px]">Like {p.firstName}’s work?</Heading>
            <p className="mt-3 mb-7 text-[17px] text-stone-600">
              Salons on Salon Staff can message {p.firstName} or ask for a number.
            </p>
            <ContactButton shared={shared} me={me} />
          </section>
        ) : (
          <div className="h-20" />
        )}
      </main>

      <ShareFooter shared={shared} me={me} />
      <PhoneBar shared={shared} me={me} />
    </div>
  );
}
