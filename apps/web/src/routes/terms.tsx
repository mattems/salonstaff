import { BRAND } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Page, PageHeader } from "@/components/page";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  head: () =>
    seo({
      title: "Terms of use",
      description:
        "The rules for using Salon Staff: for job seekers, for salons, and what isn't allowed.",
      path: "/terms",
    }),
  component: Terms,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-semibold text-lg">{title}</h2>
      {children}
    </section>
  );
}

// A draft: to be reviewed by a lawyer before launch, with the privacy page.
function Terms() {
  const support = (
    <a href={`mailto:${BRAND.supportEmail}`} className="underline">
      {BRAND.supportEmail}
    </a>
  );
  return (
    <Page width="narrow">
      <PageHeader title="Terms of use" description="Draft: to be finalised before launch." />
      <div className="space-y-8 leading-relaxed">
        <p>
          {BRAND.name} connects people looking for work in hair, barbering, beauty and nails with
          salons in Australia. It's run by Studio 372 Pty Ltd ("we"). By using the website or the
          app you agree to these terms and to our{" "}
          <Link to="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>

        <Section title="Your account">
          <ul className="list-disc space-y-2 pl-5">
            <li>You must be 16 or older.</li>
            <li>
              Give true details about yourself, and keep one account. You're responsible for what
              happens on it, so keep your email and mobile secure.
            </li>
            <li>You can delete your account at any time from your account page or the app.</li>
          </ul>
        </Section>

        <Section title="No tolerance for objectionable content or abuse">
          <p>Nobody may use {BRAND.name} to:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>harass, threaten, bully or abuse anyone;</li>
            <li>send sexual, violent, hateful or otherwise offensive messages or images;</li>
            <li>
              discriminate against anyone because of their race, sex, age, disability, religion,
              sexuality, pregnancy or any other attribute protected by law;
            </li>
            <li>
              run a scam, ask for money, or ask for bank details, passwords or identity documents
              outside a genuine job offer;
            </li>
            <li>post a job that doesn't exist, or that pays less than the law requires;</li>
            <li>pretend to be someone else, or a salon you don't work for;</li>
            <li>send spam or advertising, or use people's details for anything but hiring.</li>
          </ul>
          <p>
            If you see any of this, report it: in a conversation, open the menu and choose{" "}
            <strong>Report</strong>, or email {support}. You can also block a salon so it can't
            message you or see your number. We look at every report within 24 hours, remove what
            breaks these terms, and close the accounts of people who post it.
          </p>
        </Section>

        <Section title="If you're looking for work">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Keep your profile true: your experience, qualifications and right to work in
              Australia.
            </li>
            <li>
              Ask for endorsements only from people who have worked with you, and don't write your
              own.
            </li>
            <li>
              Salons you apply to see your profile. Who else can see it is up to you, in your
              visibility settings.
            </li>
          </ul>
        </Section>

        <Section title="If you're hiring for a salon">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Claim or add a salon only if you run it or are allowed to act for it, and keep its
              details right.
            </li>
            <li>
              Post real jobs in Australia, with pay and conditions that meet the law, including the
              award that covers the role.
            </li>
            <li>
              Use what job seekers share with you only to hire for your salon. Don't pass it on, and
              don't contact people about anything else.
            </li>
            <li>
              You're the employer: checking a person's right to work and making hiring decisions are
              yours to do.
            </li>
            <li>
              Prices are on the{" "}
              <Link to="/for-salons" className="underline">
                For salons
              </Link>{" "}
              page. What you buy is shown before you pay.
            </li>
          </ul>
        </Section>

        <Section title="Checks and badges">
          <p>
            "ID verified" means the person's identity was checked; "Work-ready" means their identity
            and their right to work in Australia were both checked. Each was true when it was done,
            through our verification provider. It isn't a promise about the person, and it doesn't
            replace the checks an employer must make. A verified salon badge means we confirmed the
            person who claimed it can act for that business.
          </p>
        </Section>

        <Section title="What you post">
          <p>
            What you add (your profile, photos, job ads, messages) stays yours. You let us store it
            and show it to the people your settings allow, and on the pages and share images we make
            from it, while it's on {BRAND.name}. Only post what you have the right to share.
          </p>
          <p>
            <strong>Write with AI</strong> drafts text from your profile. Check it before you save:
            once saved, it's yours like anything else you write.
          </p>
        </Section>

        <Section title="What we do and don't do">
          <p>
            We run the website and app that put job seekers and salons in touch. We're not an
            employer or a recruitment agency, and we're not part of any job: pay, conditions and
            hiring decisions are between the salon and the person they hire.
          </p>
          <p>
            We can remove content, and suspend or close accounts, that break these terms. If we
            close yours, we'll tell you why unless that would be unsafe or unlawful.
          </p>
        </Section>

        <Section title="Responsibility">
          <p>
            You have rights under the Australian Consumer Law that these terms don't take away.
            Beyond those, we provide {BRAND.name} as it is and don't promise it will always be
            available or that you'll find a job or a hire through it. As far as the law allows,
            we're not responsible for what job seekers and salons say or do, and if we are liable
            for something, it's limited to supplying the service again or refunding what you paid us
            in the last 12 months.
          </p>
        </Section>

        <Section title="Changes and questions">
          <p>
            If we change these terms in a way that matters, we'll tell you by email or in the app
            before the change applies. These terms are governed by the laws in force in Australia.
            Questions: {support}.
          </p>
        </Section>
      </div>
    </Page>
  );
}
