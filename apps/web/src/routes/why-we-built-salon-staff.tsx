import { BRAND } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLink } from "@/components/app-link";
import { DOC_LINK, DocPage, DocSection } from "@/components/brand/doc-page";
import { pill } from "@/components/brand/pill";
import { ContactLink } from "@/components/contact";
import { postJobCta } from "@/lib/salon-cta";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/why-we-built-salon-staff")({
  head: () =>
    seo({
      title: `Why we built ${BRAND.name}`,
      description:
        "A job site just for hair and beauty, priced for salons, with profiles that are your resume and portfolio in one. Australian owned and built in Melbourne.",
      path: "/why-we-built-salon-staff",
    }),
  component: WhyWeBuilt,
});

// In the brand (D-70). Matt's words (2026-12-13), and what it says the site
// does must stay true: change it with D-08 (applying) and D-13 (profiles). No prices, ours or
// SEEK's (Matt): keep what it says about SEEK general and factual.
function WhyWeBuilt() {
  const { me } = Route.useRouteContext();
  const postJob = postJobCta(me);
  return (
    <DocPage
      overline="About"
      title={`Why we built ${BRAND.name}`}
      description="A home for Australia's hair and beauty professionals, and a simpler, more modern way to hire them."
    >
      <DocSection title="Made for a creative industry">
        <p>
          Hair and beauty is creative work. A beautiful colour, a sharp fade, a perfect set of
          lashes: what you can do shows in your work, not in a list of past jobs.
        </p>
        <p>
          We want {BRAND.name} to be the place where hair and beauty professionals come together: to
          show their work, find their next role and meet the salons looking for them. And for
          salons, the place to find their next team member without the cost and hassle of a general
          job board.
        </p>
      </DocSection>

      <DocSection title="Better than SEEK, at a price salons can pay">
        <p>
          SEEK is built for every job in the country. A salon's ad sits next to accountants and
          truck drivers, and one ad there is expensive.
        </p>
        <p>
          Salons are under real financial pressure right now, and that cost is hard to justify, most
          of all for an apprentice, junior or casual role. So many salons don't advertise at all.
          They post in Facebook groups or ask around, and good people never hear about the job.
        </p>
        <p>
          We want to do better: a job site only for hair and beauty, simple to use and priced for a
          salon's budget.
        </p>
      </DocSection>

      <DocSection title="Resumes are old and clunky">
        <p>
          A resume is a document from another time. It's hard to update, it lives in a folder on a
          laptop, and it can't show what you do with a pair of scissors or a lash wand. Every new
          job or course means editing and sending it all over again.
        </p>
        <p>
          A {BRAND.name} profile is your digital resume and portfolio in one, always up to date and
          always ready.
        </p>
        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <p className="font-semibold text-stone-900">A resume</p>
            <p className="text-sm text-stone-600">The old way</p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-normal">
              <li>A file to find, edit and send again</li>
              <li>Out of date as soon as you finish a course</li>
              <li>Words only: nothing to show your work</li>
              <li>Says you're qualified, but nobody has checked</li>
            </ul>
          </div>
          <div className="rounded-2xl bg-sage-tile p-5 sm:p-6">
            <p className="font-semibold text-stone-900">Your {BRAND.name} profile</p>
            <p className="text-sm text-stone-700">Always up to date</p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] text-stone-800 leading-normal">
              <li>Photos of your work, with your experience, skills and qualifications</li>
              <li>What your referees say about you, in their own words</li>
              <li>A badge for each check you've passed, like your right to work</li>
              <li>Updated from your phone in a minute</li>
              <li>
                Sent with every job you apply for, with its own link to share anywhere, like your
                Instagram bio
              </li>
            </ul>
          </div>
        </div>
      </DocSection>

      <DocSection title="Hiring made easier and more modern">
        <p>
          <strong>For salons:</strong> post a job in a few minutes and it's live straight away.
          Every applicant comes with their profile, so you see their work before you meet them.
          Shortlist people and message them on {BRAND.name}, all in one place.
        </p>
        <p>
          <strong>For professionals:</strong> apply in a few taps with the profile you've already
          made. Everyone who applies has a verified Australian or New Zealand mobile and has told us
          they can work here, which cuts out the spam and overseas applications that clog up other
          sites.
        </p>
      </DocSection>

      <DocSection title={`${BRAND.name} is back`}>
        <p>
          {BRAND.name} started in 2011, as a place for salons to find staff. Since then, how people
          find work has changed: everyone's on their phone, and your portfolio lives online.
        </p>
        <p>
          So we've rebuilt {BRAND.name} from the ground up for how hair and beauty works today, to
          help professionals and salons find each other again.
        </p>
      </DocSection>

      <DocSection title="Australian owned, built in Melbourne">
        <p>
          {BRAND.name} is owned and operated in Australia, and built in Melbourne. It's made for the
          salons here and the people who work in them.
        </p>
        <p>
          Questions or ideas? <ContactLink className={DOC_LINK}>Send us a message</ContactLink> or
          email{" "}
          <a href={`mailto:${BRAND.supportEmail}`} className={DOC_LINK}>
            {BRAND.supportEmail}
          </a>
          . We'd love to hear from you.
        </p>
      </DocSection>

      {/* Each account is one kind (D-61): only what this one can use. */}
      <div className="flex flex-wrap gap-2">
        {me?.kind !== "salon" && (
          <Link
            to={me ? "/account" : "/sign-in"}
            search={me ? undefined : { as: "seeker", next: "/account" }}
            className={pill("light", "solid", "lg")}
          >
            {me ? "Go to your profile" : "Make your profile"}
          </Link>
        )}
        {postJob && (
          <AppLink href={postJob.href} className={pill("light", me ? "solid" : "outline", "lg")}>
            {postJob.label}
          </AppLink>
        )}
      </div>
    </DocPage>
  );
}
