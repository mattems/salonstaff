import { BRAND, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DOC_LINK, DOC_LIST, DocPage, DocSection } from "@/components/brand/doc-page";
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

// Plain English, finished without a lawyer's review (Matt, 2026-12-03). Keep it true to what the
// product does, and consistent with the privacy policy (privacy.tsx); change the date when it changes.
function Terms() {
  const { idCheck, idCheckMethod } = Route.useLoaderData();
  const support = (
    <a href={`mailto:${BRAND.supportEmail}`} className={DOC_LINK}>
      {BRAND.supportEmail}
    </a>
  );
  const privacy = (
    <Link to="/privacy" search={true} className={DOC_LINK}>
      privacy policy
    </Link>
  );
  return (
    <DocPage title="Terms of use" description="Last updated 21 December 2026.">
      <p>
        {BRAND.name} connects people looking for work in hair, barbering, beauty and nails with
        salons in Australia, on salonstaff.com.au and in the {BRAND.name} app for iPhone and
        Android. It's run by {BRAND.company} (ABN {BRAND.abn}, ACN {BRAND.acn}), whose registered
        business name it is ("we", "us"). By making an account or using {BRAND.name} you agree to
        these terms. Our {privacy} explains what we do with your information.
      </p>

      <DocSection title="Your account">
        <ul className={DOC_LIST}>
          <li>
            <strong>You must be 16 or older</strong> to make an account or use {BRAND.name}. If we
            learn that someone under 16 has an account, we'll close it and delete their details.
          </li>
          <li>
            Give true details about yourself and keep them up to date, and keep to one account of
            each kind: one to look for work and one for your salons. Your account is for you alone:
            don't let anyone else use it.
          </li>
          <li>
            You're responsible for what happens on your accounts, so keep the email and mobile you
            sign in with secure, and tell us at {support} if you think someone else has got in. If
            we think an account has been got into or misused, we may suspend it while we look into
            it.
          </li>
          <li>
            You can delete your account at any time: in the app (Profile, Settings, then Delete
            account) or on the website (Account, then Security). It can't be undone. The privacy
            policy says what's deleted.
          </li>
        </ul>
      </DocSection>

      <DocSection id="conduct" title="No tolerance for objectionable content or abuse">
        <p>
          We don't tolerate objectionable content or abusive people. Nobody may use {BRAND.name} to:
        </p>
        <ul className={DOC_LIST}>
          <li>harass, threaten, bully, stalk or abuse anyone;</li>
          <li>send or post sexual, violent, hateful or otherwise offensive words or images;</li>
          <li>
            discriminate against anyone because of their race, colour, national origin, sex, gender
            identity, sexuality, age, disability, religion, pregnancy, family responsibilities or
            any other attribute protected by law;
          </li>
          <li>
            run a scam, ask for money, or ask for bank details, passwords or identity documents
            outside a genuine job offer;
          </li>
          <li>
            post a job that doesn't exist, or that pays less than the law (including the award that
            covers the role) requires;
          </li>
          <li>pretend to be someone else, or a salon you don't work for;</li>
          <li>
            post pictures or video made or changed with AI in a way that misleads (a "deepfake"), or
            someone else's work as your own;
          </li>
          <li>
            send spam or advertising, or use anyone's details for anything other than hiring for
            your salon;
          </li>
          <li>
            copy or collect job ads, salons or other people's details or profiles, by hand or
            automatically (with bots, scrapers or scripts), or use them to train AI;
          </li>
          <li>try to get into accounts, data or parts of {BRAND.name} that aren't yours;</li>
          <li>
            upload viruses or other harmful code, overload or disrupt {BRAND.name}, try to take its
            code apart, or get round its limits and safety checks (such as the check that you're a
            person, or the daily limits on contacting people).
          </li>
        </ul>
        <p>
          <strong>Report it, block it.</strong> If a salon messages you in a way that breaks these
          terms, open the conversation's menu and choose <strong>Report</strong>, in the app or on
          the website. You can also choose <strong>Block</strong>: a blocked salon can't message you
          or see your number. In the app you can report a job ad or a salon's page from its menu
          too, and salons can report or block a job seeker. For anything else, email {support}.
        </p>
        <p>
          <strong>We look at every report within 24 hours.</strong> We remove content that breaks
          these terms, and suspend or close the accounts of the people who posted it. The person you
          reported isn't told who reported them.
        </p>
      </DocSection>

      <DocSection title="If you're looking for work">
        <ul className={DOC_LIST}>
          <li>
            Keep your profile true: your name, experience, qualifications and your right to work in
            Australia. Make a profile and apply only for yourself, never for someone else.
          </li>
          <li>
            To apply for a job you need a verified Australian or New Zealand mobile, and you confirm
            that you live in Australia and have the right to work here. Apply only when that's true.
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
            (including the client's agreement, for a photo of their hair or nails). Portfolio photos
            must be of your own work.
          </li>
          <li>
            We check salons, but we can't promise every job is real, still open or as described: a
            salon may fill a job before its ad comes down. Never pay anyone to get a job, and tell
            us if a salon asks you to. Take the care you would with anyone new when you meet a salon
            for an interview or a trial.
          </li>
        </ul>
      </DocSection>

      <DocSection id="hiring" title="If you're hiring for a salon">
        <ul className={DOC_LIST}>
          <li>
            Claim or add a salon only if you run it or are allowed to act for it, and keep its
            details right. Invite only people who work for the salon to its team; you're responsible
            for what they do on its behalf.
          </li>
          <li>
            Post real jobs in Australia, with pay and conditions that meet the law, including the
            award that covers the role.
          </li>
          <li>
            Use what job seekers share with you only to hire for your salon. Don't pass it on, don't
            keep it longer than you need it, and don't contact people about anything else.
          </li>
          <li>
            You're the employer: checking a person's right to work, their qualifications and their
            references, and making hiring decisions, are yours to do.
          </li>
          <li>
            Prices are on the{" "}
            <Link to="/for-salons" className={DOC_LINK}>
              For salons
            </Link>{" "}
            page. What you buy, and whether it renews, is shown before you pay. Payments are taken
            by Stripe.
          </li>
          <li>
            Stay within what you've paid for and the limits on contacting people, and don't make
            extra salons or accounts to get round them.
          </li>
        </ul>
      </DocSection>

      <DocSection title="Checks and badges">
        <p>
          A badge or tick on a profile says that a check was passed:{" "}
          {idCheck && (
            <>
              <strong>ID verified</strong> (the person's identity, checked{" "}
              {idCheckMethod === "manual" ? "by our staff" : "by our identity provider"}; the ID
              check is optional),{" "}
            </>
          )}
          <strong>Work rights checked</strong> (their right to work in Australia), or a{" "}
          <strong>verified</strong> qualification (we saw the certificate). Each was true when the
          check was done. A badge isn't a promise about the person, and it doesn't replace the
          checks an employer must make.
        </p>
        <p>
          <strong>Verified business</strong> on a salon means we checked that whoever manages it on
          Salon Staff runs the business: by a code sent to the business's own listed email or phone,
          or by our own checks. It isn't a promise about the salon.
        </p>
      </DocSection>

      <DocSection title="What you post">
        <p>
          What you add (your profile, photos, job ads, messages) stays yours. You let us store it,
          show it to the people your settings allow, and use it on the pages and share images we
          make from it, for as long as it's on {BRAND.name}. Only post what's true and what you have
          the right to share.
        </p>
        <p>
          If you send us ideas or feedback, we may use them without paying you or owing you anything
          for them.
        </p>
      </DocSection>

      <DocSection title="AI">
        <p>
          <strong>Write with AI</strong> drafts your headline and about from your profile. Check it
          before you save it: a draft can get things wrong, and once saved it's yours like anything
          else you write.
        </p>
        <p>
          <strong>Catch me up</strong> sums up a conversation for a salon's team. A summary can miss
          things or get them wrong, so read the messages before you rely on it.
        </p>
        <p>
          AI doesn't decide anything about you on {BRAND.name}: it doesn't rank or filter
          applicants, and the salon makes every hiring decision.
        </p>
      </DocSection>

      <DocSection title="What we do and don't do">
        <p>
          We run the website and app that put job seekers and salons in touch. We're not an employer
          or a recruitment agency, and we're not part of any job: pay, conditions and hiring
          decisions are between the salon and the person they hire.
        </p>
        <p>
          Salons can pay to feature a job. Featured jobs come first in search results, marked{" "}
          <strong>Featured</strong>. After them come the nearest jobs (when you search near a
          place), then the newest.
        </p>
        <p>
          Links to other websites and apps (a salon's website or Instagram, say) take you to places
          we don't run, and we're not responsible for them.
        </p>
        <p>
          We can remove content, and suspend or close accounts, that break these terms or put people
          at risk. If we close yours, we'll tell you why unless that would be unsafe or unlawful. If
          you think we got it wrong, email {support}.
        </p>
        <p>
          We may change or stop parts of {BRAND.name}. If we ever close it, we'll give you notice
          first.
        </p>
      </DocSection>

      <DocSection title="Responsibility">
        <p>
          You have rights under the Australian Consumer Law that these terms don't take away. Beyond
          those, we provide {BRAND.name} as it is and don't promise it will always be available or
          that you'll find a job or a hire through it. We don't check everything people post, so use
          your own judgement. As far as the law allows, we're not responsible for what job seekers
          and salons say or do, or for indirect losses such as lost profits, business or data, and
          if we are liable for something, it's limited to supplying the service again or refunding
          what you paid us in the last 12 months.
        </p>
        <p>
          If you break these terms or the law and that costs us (for example, someone makes a claim
          against us over a job ad you posted), you're responsible for that cost, except as far as
          we caused it.
        </p>
      </DocSection>

      <DocSection title="Our name and content">
        <p>
          {BRAND.name}'s name, logo, design, code and writing belong to us or are used with
          permission. You may use the website and app to find work or to hire, but not copy, sell or
          reuse them otherwise without our written agreement.
        </p>
      </DocSection>

      <DocSection title="The app stores">
        <p>
          These terms are between you and us, not Apple or Google. Apple and Google aren't
          responsible for {BRAND.name} or its support, but Apple and its subsidiaries can enforce
          these terms as they apply to the iPhone app.
        </p>
      </DocSection>

      <DocSection title="Changes and questions">
        <p>
          If we change these terms in a way that matters, we'll tell you by email or in the app
          before the change applies. If you keep using {BRAND.name} after that, the new terms apply
          to you; if you don't agree with them, you can delete your account. The date at the top
          says when they last changed. Questions or complaints: {support}.
        </p>
      </DocSection>

      <DocSection title="The legal bits">
        <ul className={DOC_LIST}>
          <li>
            You can't pass your account or these terms to anyone else. We may pass {BRAND.name} and
            these terms to a business that takes it over, and we'll tell you if we do.
          </li>
          <li>If a court finds part of these terms can't apply, the rest still does.</li>
          <li>If we don't act on a breach of these terms straight away, we can still act later.</li>
          <li>
            We're not responsible for failures caused by things beyond our reasonable control, like
            an outage at a service we rely on.
          </li>
          <li>These terms are governed by the laws in force in Victoria, Australia.</li>
        </ul>
      </DocSection>
    </DocPage>
  );
}
