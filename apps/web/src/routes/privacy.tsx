import { BRAND, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Page, PageHeader } from "@/components/page";
import { api } from "@/lib/api";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  // Whether the ID check is offered (D-29): while it's off, Vericheck isn't part of the policy.
  loader: async () => (await api.GET("/v1/site/features")).data ?? SITE_SETTING_DEFAULTS,
  head: () =>
    seo({
      title: "Privacy policy",
      description:
        "What Salon Staff collects, who sees it, who we share it with, how long we keep it, and how to delete your account.",
      path: "/privacy",
    }),
  component: Privacy,
});

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <h2 className="font-semibold text-lg">{title}</h2>
      {children}
    </section>
  );
}

/** The ID check's part of the policy (D-25), shown only while it's offered (D-29). */
function IdCheck() {
  return (
    <>
      <p>
        <strong>ID check (optional).</strong> It's done by Vericheck, our identity provider: you
        photograph your ID and take a selfie, in the app or on the website. Vericheck checks the
        document and that the selfie matches it, then deletes the photos once the check ends. We
        receive only the result: a verification ID (SSV-…), the date, whether the name on your ID
        matches your profile, whether you're 18 or over, and the document's type, issuing country
        and expiry, signed by Vericheck so the pass can be proved. Never your document number or
        date of birth, and never the images.
      </p>
      <p>
        So that a later check can be a selfie only, and to spot one face on two accounts, Vericheck
        keeps a face template: numbers describing your face, not a picture. That's biometric
        information, which the law treats as sensitive; you agree to it when you start the check.
        Vericheck uses it only for {BRAND.name}, deletes it when you delete your account (or when
        our staff reset your checks), and in any case after 2 years.
      </p>
    </>
  );
}

// Plain English, finished without a lawyer's review (Matt, 2026-12-03). It must say what the code
// does: when the product starts collecting, sharing or keeping something new, change this page (and
// the App Store privacy label and Google Play's data safety form) in the same change, and the date.
// `#delete-account` is the address given to Google Play for deleting an account. The ID check's
// parts show only while staff have it on in the admin portal's Settings (D-29).
function Privacy() {
  const { idCheck } = Route.useLoaderData();
  const support = (
    <a href={`mailto:${BRAND.supportEmail}`} className="underline">
      {BRAND.supportEmail}
    </a>
  );
  return (
    <Page width="narrow">
      <PageHeader title="Privacy policy" description="Last updated 13 December 2026." />
      <div className="space-y-8 leading-relaxed">
        <p>
          {BRAND.name} (salonstaff.com.au and the {BRAND.name} app for iPhone and Android) is run by
          Studio 372 Pty Ltd ("we", "us"). This policy explains what we collect, why, who sees it,
          who we share it with, how long we keep it and what you can do about it. We handle personal
          information under the Australian Privacy Principles in the Privacy Act 1988. Questions,
          requests and complaints: {support}.
        </p>

        <Section title="The short version">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              We collect what you give us to find work or hire, and use it for that and to keep{" "}
              {BRAND.name} safe.
            </li>
            <li>
              We don't sell your information, show ads, or track you across other apps or websites.
            </li>
            <li>
              {idCheck && "We never keep images of your ID. "}Certificates and visa details are
              deleted once they've been checked.
            </li>
            <li>You choose who sees your profile, and you can delete your account at any time.</li>
          </ul>
        </Section>

        <Section title="What we collect, and why">
          <p>
            <strong>Your account.</strong> Your name, email address and mobile number, and how you
            sign in. There are two kinds of account. A job seeker's is signed in to with a code to a
            verified Australian or New Zealand mobile, which helps keep out fake and overseas
            applications; salons see that mobile only if your contact settings allow. A salon's is
            signed in to with a code to your email, or with Apple or Google, which give us your name
            and email (Apple may give a private relay address instead). We don't use passwords. A
            salon account can add a phone number, which we pass on to a business when you claim its
            listing, and a photo: your salons' teams see it next to your name, and job seekers see
            it by the messages you write to them.
          </p>
          <p>
            <strong>Your profile</strong> (if you're looking for work): your name, photo, suburb,
            state and postcode, the roles you do and want, your experience, education and
            qualifications, specialties and brands, availability and how far you'll travel, the pay
            you're after (if you say), your Instagram and TikTok (if you add them), your portfolio
            photos, your headline and about, and your right to work in Australia (citizen, permanent
            resident or visa). We use it to show you to salons as your settings allow, and to match
            you to jobs.
          </p>
          <p>
            <strong>Applications and messages.</strong> The jobs you apply for or save, what you
            write when you apply, the status of each application, and your conversations with
            salons. Messages are kept so both sides can read them, and so we can look into a report.
          </p>
          <p>
            <strong>Endorsements.</strong> When you ask someone to endorse you, you give us their
            name and email, and we send them one email asking. If they write it, we keep what they
            wrote, their job title and salon, a phone number if they give one, and whether salons
            may contact them. Referees can ask us at {support} to remove an endorsement they wrote.
          </p>
          <p>
            <strong>Using {BRAND.name}.</strong> For each device you're signed in on, the kind of
            device or browser, its IP address and when it was last used, so you can see where you're
            signed in and sign out (on your account's Security page). The app's notification token,
            so we can send you push notifications. A record of changes made to your account (what
            changed, when, and the IP address it came from), to keep accounts secure and find abuse.
          </p>
          <p>
            <strong>Location.</strong> The app doesn't use your phone's location. On the website,
            "Near me" uses your browser's location only when you press it, rounded to about 1 km, to
            search near you; it isn't saved to your account.
          </p>
          <p>
            <strong>If you hire for a salon:</strong> your name, email and mobile, your role on the
            salon's team, the salon's details and ABN, what you give to claim a listing, the jobs
            you post, and what you've bought (Stripe takes card payments: we never see your card
            number).
          </p>
          <p>
            <strong>Salons in our directory.</strong> We keep a list of salons built from public
            business information (Overture Maps, the Australian Bureau of Statistics and the
            Australian Business Register): the business name, address, phone, email, website and
            ABN. For a sole trader that may include a person's name. We use it so salons can find
            and claim theirs, and to send claim codes to the business's own details. A salon gets a
            public page only once someone who runs it claims it. An owner can correct its details,
            or ask us at {support} to remove it.
          </p>
        </Section>

        <Section
          id="checks"
          title={
            idCheck
              ? "Identity, work rights and qualification checks"
              : "Work rights and qualification checks"
          }
        >
          {idCheck && <IdCheck />}
          <p>
            <strong>Work rights.</strong> You tell us whether you're a citizen, a permanent resident
            or on a visa. Visa holders give their visa grant number and passport country, which our
            staff check on the Department of Home Affairs' VEVO service. Both are deleted as soon as
            the check is decided; we keep how your right to work was checked and when.
          </p>
          <p>
            <strong>Qualifications.</strong> A certificate you send is stored privately and seen
            only by our staff. It's deleted as soon as they decide; we keep the qualification's
            title and the outcome.
          </p>
          <p>
            Anything waiting for our staff is deleted after 30 days if nobody has decided. Salons
            see the badges and verification IDs, never documents.
          </p>
        </Section>

        <Section id="write-with-ai" title="Write with AI">
          <p>
            If you press "Write with AI" for your headline and about, we send the work details on
            your profile to Anthropic, whose Claude model writes a draft for you to edit. That's
            your first name, roles, years of experience, suburb and state, specialties, brands,
            kinds of work and days, how far you'll travel, your experience and qualifications, the
            endorsements you show, and your current headline and about. Never your last name,
            contact details, pay, work rights or checks. We don't keep the draft unless you save it,
            and Anthropic doesn't use it to train its models. Nothing is sent unless you press the
            button.
          </p>
          <p>
            Someone on a salon's team can press "Catch me up" on a conversation between their salon
            and a job seeker. We then send that conversation to Anthropic, whose Claude model sums
            it up for them: the salon's name, the first names of the people writing, the jobs it's
            about, and the messages. Never anyone's last name, profile, contact details on file or
            checks. The summary is kept in the conversation for the salon's team (owners and
            managers) until one of them deletes it, or the conversation is deleted with your
            account. You never see it, and Anthropic doesn't use it to train its models.
          </p>
        </Section>

        <Section id="reports" title="Reports and blocks">
          <p>
            If you report a salon's messages, our staff see the reason you gave and a copy of your
            last 20 messages with that salon, kept with the report so we can look into it. The salon
            isn't told who reported it. If you block a salon, it isn't told: it just can't message
            you or see your number. Our staff don't read conversations otherwise.
          </p>
        </Section>

        <Section id="contact-form" title="Writing to us">
          <p>
            When you use our contact form, you give us what it's about, your name, your email or
            phone (or both), how you'd like us to reply, and your message. With it we note the page
            you sent it from and, if you're signed in, which account sent it. It's emailed to our
            support inbox, with replies going to the email you gave, so we can answer you. We don't
            save it in {BRAND.name} itself, send anything to the email or phone you give except our
            reply, or use it for anything else. It stays in our support inbox while we need it to
            help you and to keep a record of what we said.
          </p>
          <p>
            So the form can't be used to flood us, the website first checks you're a person when you
            aren't signed in (Cloudflare Turnstile), and we count the messages from each IP address
            and each sender for two days. We keep those counts as scrambled codes, not the addresses
            themselves.
          </p>
        </Section>

        <Section title="Who sees what">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Salons you apply to</strong> see your profile, your checks' badges and
              verification IDs, and your application.
            </li>
            <li>
              <strong>Other salons</strong> on {BRAND.name} can see your profile unless you set it
              to Hidden, or hide it from that salon. They can message you or see your mobile only if
              your contact settings allow.
            </li>
            <li>
              <strong>Anyone with your share link</strong> sees your public profile, but only while
              it's set to Public: your first name and last initial, photo, headline and work
              details. Never your contact details, pay or verification IDs. Search engines don't
              list it.
            </li>
            <li>
              <strong>Referees' contact details</strong> go only to salons you apply to, and only if
              the referee agreed.
            </li>
            <li>
              Your email address is never shown to salons. Your photos are stored at web addresses
              that anyone who has the address can open, so only add photos you're happy to be seen.
            </li>
            <li>
              <strong>Our staff</strong> see what they need to run checks, answer reports and
              support requests, and keep {BRAND.name} safe.
            </li>
          </ul>
        </Section>

        <Section title="Who we share it with">
          <p>
            We share personal information only with the services that run {BRAND.name} for us, each
            for its own job, and they may use it only to do that job:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Cloudflare</strong> hosts the website, the app's server and uploaded files,
              and checks it's a person, not a bot, signing in or writing to us (Turnstile).
            </li>
            <li>
              <strong>PlanetScale</strong> runs our database, in Sydney.
            </li>
            {idCheck && (
              <li>
                <strong>Vericheck</strong> does ID checks (above).
              </li>
            )}
            <li>
              <strong>Twilio</strong> sends sign-in codes and texts to your mobile.
            </li>
            <li>
              <strong>Resend</strong> sends our emails.
            </li>
            <li>
              <strong>Apple and Google</strong> sign you in if you choose them, and deliver push
              notifications (Apple's push service, and Google's Firebase Cloud Messaging on
              Android), which carry the notice's text to your phone.
            </li>
            <li>
              <strong>Anthropic</strong> writes drafts when you press "Write with AI", and catch-ups
              when a salon presses "Catch me up" (above).
            </li>
            <li>
              <strong>Stripe</strong> takes salons' payments.
            </li>
          </ul>
          <p>
            We also check visa details with the Department of Home Affairs and ABNs with the
            Australian Business Register, and we'll share information when the law requires it, or
            to protect someone from serious harm. We don't sell personal information or share it for
            advertising.
          </p>
          <p>
            <strong>Outside Australia.</strong> Our database is in Australia, but Cloudflare,
            Twilio, Resend, Apple, Google, Anthropic and Stripe are based in the United States and
            may handle information there or elsewhere. We choose services that protect it as the
            Australian Privacy Principles require.
          </p>
        </Section>

        <Section id="cookies" title="Cookies and analytics">
          <p>
            The website sets one cookie to keep you signed in, and a short-lived one while you sign
            in with Apple or Google. The app keeps your sign-in in your phone's secure storage. We
            count page visits with Cloudflare Web Analytics, which uses no cookies and doesn't
            identify you. There are no advertising or tracking cookies, and no analytics in the app.
            Face ID or fingerprint unlock happens on your phone: we never receive it.
          </p>
        </Section>

        <Section id="delete-account" title="Deleting your account, and how long we keep things">
          <p>
            We keep your information while you have an account. You can delete it at any time, and
            it can't be undone:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>In the app:</strong> Profile, then Delete account.
            </li>
            <li>
              <strong>On the website:</strong> sign in (job seekers with their mobile), then{" "}
              <Link to="/account/security" className="underline">
                Account, then Security
              </Link>
              , then Delete your account. If you hire for a salon: Account, then Delete your
              account.
            </li>
            <li>
              <strong>By email:</strong> write to {support} from the email address on your account,
              and we'll delete it within 30 days.
            </li>
          </ul>
          <p>
            Deleting your account deletes, straight away, your profile, photos, endorsements,
            applications, conversations, reports and checks, and signs you out everywhere
            {idCheck ? "; Vericheck deletes your face template" : ""}. A salon you created is
            deleted with its jobs, and a directory listing you claimed goes back to being unclaimed.
            Messages you sent for a salon stay in that salon's conversations.
          </p>
          <p>
            We keep the record of changes to accounts (what changed, when, and from which IP
            address), with your account's ID but no profile, for as long as we need it for security
            and to meet legal obligations. Copies in our database backups are replaced in the normal
            backup cycle. Sign-in sessions end after 60 days without use.
          </p>
        </Section>

        <Section title="Keeping it safe">
          <p>
            Everything is sent over encrypted connections and stored encrypted. Certificates and
            visa details sit in private storage only our checking staff can reach, and our staff
            portal needs a separate sign-in. If a data breach is likely to cause you serious harm,
            we'll tell you and the Office of the Australian Information Commissioner.
          </p>
        </Section>

        <Section title="Your choices and rights">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              See and change most of your information on your profile and account pages. For a copy
              of everything we hold about you, or to correct something you can't change yourself,
              email {support}. We'll answer within 30 days.
            </li>
            <li>
              Choose who sees your profile (Public, Salons only or Hidden), hide it from particular
              salons, and choose how salons may contact you.
            </li>
            <li>
              Turn each kind of notification off, by push or email, in the app's Settings, or in
              your phone's settings.
            </li>
            <li>
              If you're unhappy with how we've handled your information, email {support}. If our
              answer doesn't settle it, you can complain to the{" "}
              <a href="https://www.oaic.gov.au" className="underline">
                Office of the Australian Information Commissioner
              </a>
              .
            </li>
          </ul>
        </Section>

        <Section title="Age">
          <p>
            {BRAND.name} is for people 16 and older (see the{" "}
            <Link to="/terms" search={true} className="underline">
              terms of use
            </Link>
            ). We don't knowingly collect information about anyone younger; if we learn we have, we
            delete it.
          </p>
        </Section>

        <Section title="Changes">
          <p>
            If we change this policy in a way that matters, we'll tell you by email or in the app
            before the change applies. The date at the top says when it last changed.
          </p>
        </Section>
      </div>
    </Page>
  );
}
