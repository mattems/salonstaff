/**
 * A salon's page on the public site (D-64): its cover and logo as on a job ad, the name in the
 * serif, its links, About and its jobs. Beside them (under them on a phone) the contact card, in
 * the app's contact rows; contact details are for signed-in visitors only.
 */
import { BRAND, jobsLandingPath, salonsLandingPath } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { Globe, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { signInPath } from "@/lib/session";
import { AppLink } from "./app-link";
import { JobGrid } from "./brand/job-card";
import { BrandLogo, Breadcrumbs, Fact, Overline, VerifiedTick } from "./brand/parts";
import { pill } from "./brand/pill";
import { FRAME } from "./brand/public-frame";
import type { SalonPage } from "./salons-pages";

/** A social link as the salon typed it: a whole address, or a handle with or without the @. */
function socialHref(base: string, value: string) {
  const typed = value.trim();
  if (/^https?:\/\//i.test(typed)) return typed;
  if (/^(www\.)?(instagram|tiktok)\.com\//i.test(typed)) return `https://${typed}`;
  return `${base}${typed.replace(/^@/, "")}`;
}

/** "willowandash.com.au", from "https://www.willowandash.com.au/". */
const bareHost = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

const stroke = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "size-4",
} as const;

// Lucide has no brand marks, so these two are drawn here in its stroke.
function InstagramIcon() {
  return (
    <svg {...stroke} aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg {...stroke} aria-hidden>
      <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
      <path d="M14 3c.4 2.6 2.2 4.4 5 4.6" />
    </svg>
  );
}

export function SalonPageView({ page }: { page: SalonPage }) {
  const { salon, jobs } = page;
  const contact = salon.contact;
  const place = { state: salon.state, suburbSlug: salon.suburbSlug };
  const links: { href: string; label: string; icon: ReactNode }[] = [
    ...(salon.website
      ? [{ href: salon.website, label: "Website", icon: <Globe className="size-4" aria-hidden /> }]
      : []),
    ...(salon.instagram
      ? [
          {
            href: socialHref("https://www.instagram.com/", salon.instagram),
            label: "Instagram",
            icon: <InstagramIcon />,
          },
        ]
      : []),
    ...(salon.tiktok
      ? [
          {
            href: socialHref("https://www.tiktok.com/@", salon.tiktok),
            label: "TikTok",
            icon: <TikTokIcon />,
          },
        ]
      : []),
  ];
  return (
    <>
      <div className={cn(FRAME, "pt-3 sm:pt-5")}>
        <Breadcrumbs crumbs={page.breadcrumbs} className="mb-4" />
        <div className="relative h-[200px] overflow-hidden rounded-[20px] bg-teal-soft sm:h-[300px] sm:rounded-3xl">
          {salon.heroUrl && (
            <img src={salon.heroUrl} alt="" className="absolute inset-0 size-full object-cover" />
          )}
        </div>
      </div>

      <section className={FRAME}>
        <div className="relative z-10 -mt-10 pl-4 sm:-mt-[52px] sm:pl-6">
          <BrandLogo
            name={salon.name}
            logoUrl={salon.logoUrl}
            size="lg"
            className="size-[84px] rounded-[22px] border-4 border-bone sm:size-[104px] sm:rounded-[26px]"
          />
        </div>
        <div className="mt-3.5 flex flex-col gap-4 sm:mt-[18px] lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 font-display text-[44px] leading-[1.02] tracking-[-0.8px] sm:gap-3.5 sm:text-[64px] sm:leading-[1.05] sm:tracking-[-1px]">
              <span className="min-w-0">{salon.name}</span>
              {salon.verified && <VerifiedTick className="size-[22px] sm:size-7" />}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[15px] text-stone-600 sm:text-base">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden />
                {salon.suburb}, {salon.state} {salon.postcode}
              </span>
              {jobs.length > 0 && (
                <span className="inline-flex h-[26px] items-center rounded-full bg-teal-soft px-2.5 font-semibold text-[13px] text-teal">
                  Hiring now
                </span>
              )}
            </p>
          </div>
          {(links.length > 0 || jobs.length > 0) && (
            <div className="flex gap-2 sm:flex-wrap lg:shrink-0">
              {links.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  rel="nofollow noopener"
                  target="_blank"
                  className={cn(
                    pill("light", "soft", "sm"),
                    "max-sm:min-w-0 max-sm:flex-1 max-sm:gap-1.5 max-sm:px-2 max-sm:text-[13px]",
                  )}
                >
                  {link.icon}
                  {link.label}
                </a>
              ))}
              {jobs.length > 0 && (
                <a href="#jobs" className={cn(pill("light", "solid", "sm"), "max-sm:hidden")}>
                  See {jobs.length === 1 ? "the job" : `${jobs.length} jobs`}
                </a>
              )}
            </div>
          )}
        </div>
      </section>

      <div
        className={cn(
          FRAME,
          "flex flex-col gap-8 pt-8 pb-16 sm:pt-11 lg:flex-row lg:items-start lg:gap-12 lg:pb-20",
        )}
      >
        <article className="min-w-0 flex-1">
          {salon.about && (
            <section className="mb-9 max-w-[680px] sm:mb-12">
              <Overline as="h2">About</Overline>
              <p className="mt-3 whitespace-pre-line text-pretty text-base leading-[1.65] sm:text-[17px]">
                {salon.about}
              </p>
            </section>
          )}
          <section id="jobs" className="scroll-mt-20">
            {jobs.length > 0 ? (
              <>
                <h2 className="font-bold text-xl leading-[26px] sm:text-[22px] sm:leading-7">
                  Jobs at {salon.name}
                </h2>
                <p className="mt-1 mb-4 text-[15px] text-stone-600">
                  {jobs.length === 1 ? "1 job open" : `${jobs.length} jobs open`}. Apply with your{" "}
                  {BRAND.name} profile.
                </p>
                <JobGrid jobs={jobs} columns={2} showSalon={false} />
              </>
            ) : (
              <>
                <h2 className="mb-4 font-bold text-xl leading-[26px] sm:text-[22px] sm:leading-7">
                  Jobs
                </h2>
                <div className="rounded-2xl border border-hairline bg-white px-5 py-8 text-center sm:px-7">
                  <p className="font-semibold text-[17px] sm:text-lg">
                    {salon.name} isn’t hiring right now
                  </p>
                  <p className="mt-1.5 text-[15px] text-stone-600 sm:text-base">
                    Look at other salons nearby, or check back soon.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <AppLink
                      preload
                      href={salonsLandingPath(place)}
                      className={pill("light", "outline", "sm")}
                    >
                      Salons in {salon.suburb}
                    </AppLink>
                    <AppLink
                      preload
                      href={jobsLandingPath(place)}
                      className={pill("light", "soft", "sm")}
                    >
                      Jobs in {salon.suburb}
                    </AppLink>
                  </div>
                </div>
              </>
            )}
          </section>
        </article>

        <aside className="flex flex-col gap-4 lg:w-[360px] lg:shrink-0">
          <div className="rounded-[20px] border border-hairline bg-white px-5 py-5 sm:rounded-3xl sm:px-6">
            <Overline as="h2">Contact</Overline>
            {contact ? (
              contact.address || contact.phone || contact.email || salon.website ? (
                <dl className="mt-3.5 flex flex-col gap-3.5">
                  {contact.address && (
                    <Fact icon={<MapPin />} label="Address">
                      {contact.address}
                    </Fact>
                  )}
                  {contact.phone && (
                    <Fact icon={<Phone />} label="Phone">
                      <a href={`tel:${contact.phone}`} className="text-teal hover:text-teal-dark">
                        {contact.phone}
                      </a>
                    </Fact>
                  )}
                  {contact.email && (
                    <Fact icon={<Mail />} label="Email">
                      <a
                        href={`mailto:${contact.email}`}
                        className="break-all text-teal hover:text-teal-dark"
                      >
                        {contact.email}
                      </a>
                    </Fact>
                  )}
                  {salon.website && (
                    <Fact icon={<Globe />} label="Website">
                      <a
                        href={salon.website}
                        rel="nofollow noopener"
                        target="_blank"
                        className="break-all text-teal hover:text-teal-dark"
                      >
                        {bareHost(salon.website)}
                      </a>
                    </Fact>
                  )}
                </dl>
              ) : (
                <p className="mt-2.5 text-[15px] text-stone-600">No contact details listed.</p>
              )
            ) : (
              <>
                <p className="mt-2.5 text-[15px] text-stone-600">
                  Sign in to see their phone, email and address.
                </p>
                <AppLink
                  href={signInPath(salon.path)}
                  className={cn(pill("light", "outline", "md"), "mt-4 w-full")}
                >
                  Sign in
                </AppLink>
              </>
            )}
            {salon.verified && (
              <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-teal-tint px-3.5 py-3 text-sm leading-[1.45]">
                <ShieldCheck className="mt-px size-[18px] shrink-0 text-teal" aria-hidden />
                <span>
                  <strong className="font-semibold">Verified business.</strong> We’ve checked who
                  runs it.{" "}
                  <AppLink
                    href="/how-we-verify"
                    className="font-semibold text-teal hover:text-teal-dark"
                  >
                    How we verify
                  </AppLink>
                </span>
              </p>
            )}
          </div>
          <p className="px-2 text-[13px] text-stone-600">
            {page.claimable ? "Is this your business?" : "Taken over this business?"}{" "}
            <AppLink
              href={`${salon.path}/claim`}
              className="font-semibold text-teal hover:text-teal-dark"
            >
              Claim it
            </AppLink>
          </p>
        </aside>
      </div>
    </>
  );
}
