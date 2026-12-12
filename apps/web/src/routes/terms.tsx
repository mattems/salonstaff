import { BRAND, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Page, PageHeader } from "@/components/page";
import { api } from "@/lib/api";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  // Whether the ID check is offered (D-29): its badge is mentioned only while it is.
  loader: async () => (await api.GET("/v1/site/features")).data ?? SITE_SETTING_DEFAULTS,
  head: () =>
    seo({
      title: "Terms of use",
      description:
        "The rules for using Salon Staff: for job seekers, for salons, and what isn't allowed.",
      path: "/terms",
    }),
  component: Terms,
});

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <h2 className="font-semibold text-lg">{title}</h2>
      {children}
    </section>
  );
}

// Plain English, finished without a lawyer's review (Matt, 2026-12-03). Keep it true to what the
// product does, and consistent with the privacy policy (privacy.tsx); change the date when it changes.
function Terms() {
  const { idCheck } = Route.useLoaderData();
  const support = (
    <a href={`mailto:${BRAND.supportEmail}`} className="underline">
      {BRAND.supportEmail}
    </a>
  );
  const privacy = (
    <Link to="/privacy" search={true} className="underline">
      privacy policy
    </Link>
  );
  return (
    <Page width="narrow">
      <PageHeader title="Terms of use" description="Last updated 3 December 2026." />
      <div className="space-y-8 leading-relaxed">
        <p>
          {BRAND.name} connects people looking for work in hair, barbering, beauty and nails with
          salons in Australia, on salonstaff.com.au and in the {BRAND.name} app for iPhone and
          Android. It's run by Studio 372 Pty Ltd ("we", "us"). By making an account or using{" "}
          {BRAND.name} you agree to these terms. Our {privacy} explains what we do with your
          information.
        </p>

        <Section title="Your account">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>You must be 16 or older</strong> to make an account or use {BRAND.name}. If we
              learn that someone under 16 has an account, we'll close it and delete their details.
            </li>
            <li>
              Give true details about yourself, and keep to one account of each kind: one to look
              for work and one for your salons. You're responsible for what happens on them, so keep
              the email and mobile you sign in with secure, and tell us at {support} if you think
              someone else has got in.
            </li>
            <li>
              You can delete your account at any time: in the app (Profile, then Delete account) or
              on the website (Account, then Security). It can't be undone. The privacy policy says
              what's deleted.
            </li>
          </ul>
        </Section>

        <Section id="conduct" title="No tolerance for objectionable content or abuse">
          <p>
            We don't tolerate objectionable content or abusive people. Nobody may use {BRAND.name}{" "}
            to:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>harass, threaten, bully, stalk or abuse anyone;</li>
            <li>send or post sexual, violent, hateful or otherwise offensive words or images;</li>
            <li>
              discriminate against anyone because of their race, colour, national origin, sex,
              gender identity, sexuality, age, disability, religion, pregnancy, family
              responsibilities or any other attribute protected by law;
            </li>
            <li>
              run a scam, ask for money, or ask for bank details, passwords or identity documents
              outside a genuine job offer;
            </li>
            <li>
              post a job that doesn't exist, or that pays less than the law (including the award
              that covers the role) requires;
            </li>
            <li>pretend to be someone else, or a salon you don't work for;</li>
            <li>
              send spam or advertising, or use anyone's details for anything other than hiring for
              your salon;
            </li>
            <li>
              copy or collect other people's details or profiles, by hand or automatically, or try
              to get into accounts, data or parts of {BRAND.name} that aren't yours.
            </li>
          </ul>
          <p>
            <strong>Report it, block it.</strong> If a salon messages you in a way that breaks these
            terms, open the conversation's menu and choose <strong>Report</strong>, in the app or on
            the website. You can also choose <strong>Block</strong>: a blocked salon can't message
            you or see your number. For anything else (a job ad, a profile, a salon page), email{" "}
            {support}.
          </p>
          <p>
            <strong>We look at every report within 24 hours.</strong> We remove content that breaks
            these terms, and suspend or close the accounts of the people who posted it. The person
            you reported isn't told who reported them.
          </p>
        </Section>

        <Section title="If you're looking for work">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Keep your profile true: your name, experience, qualifications and your right to work
              in Australia.
            </li>
            <li>
              To apply for a job you need a verified Australian or New Zealand mobile, and you
              confirm that you live in Australia and have the right to work here. Apply only when
              that's true.
            </li>
            <li>
              Ask for endorsements only from people who have worked with you, and don't write your
              own.
            </li>
            <li>
              Salons you apply to see your profile. Who else can see it, and how salons can contact
              you, is up to you in your profile's settings.
            </li>
            <li>
              Only add photos you're happy for anyone to see, and that you have the right to share
              (including the client's agreement, for a photo of their hair or nails).
            </li>
          </ul>
        </Section>

        <Section id="hiring" title="If you're hiring for a salon">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Claim or add a salon only if you run it or are allowed to act for it, and keep its
              details right. Invite only people who work for the salon to its team; you're
              responsible for what they do on its behalf.
            </li>
            <li>
              Post real jobs in Australia, with pay and conditions that meet the law, including the
              award that covers the role.
            </li>
            <li>
              Use what job seekers share with you only to hire for your salon. Don't pass it on,
              don't keep it longer than you need it, and don't contact people about anything else.
            </li>
            <li>
              You're the employer: checking a person's right to work, their qualifications and their
              references, and making hiring decisions, are yours to do.
            </li>
            <li>
              Prices are on the{" "}
              <Link to="/for-salons" className="underline">
                For salons
              </Link>{" "}
              page. What you buy, and whether it renews, is shown before you pay. Payments are taken
              by Stripe.
            </li>
          </ul>
        </Section>

        <Section title="Checks and badges">
          <p>
            A badge or tick on a profile says that a check was passed:{" "}
            {idCheck && (
              <>
                <strong>ID verified</strong> (the person's identity, checked by our identity
                provider; the ID check is optional),{" "}
              </>
            )}
            <strong>Work rights checked</strong> (their right to work in Australia), or a{" "}
            <strong>verified</strong> qualification (we saw the certificate). Each was true when the
            check was done. A badge isn't a promise about the person, and it doesn't replace the
            checks an employer must make.
          </p>
          <p>
            <strong>Verified business</strong> on a salon means we checked that whoever manages it
            on Salon Staff runs the business: by a code sent to the business's own listed email or
            phone, or by our own checks. It isn't a promise about the salon.
          </p>
        </Section>

        <Section title="What you post">
          <p>
            What you add (your profile, photos, job ads, messages) stays yours. You let us store it,
            show it to the people your settings allow, and use it on the pages and share images we
            make from it, for as long as it's on {BRAND.name}. Only post what's true and what you
            have the right to share.
          </p>
          <p>
            <strong>Write with AI</strong> drafts your headline and about from your profile. Check
            it before you save it: a draft can get things wrong, and once saved it's yours like
            anything else you write.
          </p>
        </Section>

        <Section title="What we do and don't do">
          <p>
            We run the website and app that put job seekers and salons in touch. We're not an
            employer or a recruitment agency, and we're not part of any job: pay, conditions and
            hiring decisions are between the salon and the person they hire.
          </p>
          <p>
            We can remove content, and suspend or close accounts, that break these terms or put
            people at risk. If we close yours, we'll tell you why unless that would be unsafe or
            unlawful. If you think we got it wrong, email {support}.
          </p>
          <p>
            We may change or stop parts of {BRAND.name}. If we ever close it, we'll give you notice
            first.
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

        <Section title="The app stores">
          <p>
            These terms are between you and us, not Apple or Google. Apple and Google aren't
            responsible for {BRAND.name} or its support, but Apple and its subsidiaries can enforce
            these terms as they apply to the iPhone app.
          </p>
        </Section>

        <Section title="Changes and questions">
          <p>
            If we change these terms in a way that matters, we'll tell you by email or in the app
            before the change applies. The date at the top says when they last changed. These terms
            are governed by the laws in force in Australia. Questions or complaints: {support}.
          </p>
        </Section>
      </div>
    </Page>
  );
}
