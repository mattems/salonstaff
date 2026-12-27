import { BRAND, SITE_SETTING_DEFAULTS, VERIFICATION_SCORE_PARTS } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DOC_LINK, DOC_LIST, DocPage, DocSection } from "@/components/brand/doc-page";
import { api } from "@/lib/api";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  // Whether the ID check is offered (D-29), and how (D-80): only what's in use is in the policy.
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

/** The ID check by photos (D-80), shown only while it's offered that way (D-29). */
function IdPhotos() {
  return (
    <p>
      <strong>ID check (optional).</strong> You send a photo of your ID (a driver licence, passport
      or photo card) and a selfie holding it, in the app or on the website. They're stored privately
      and seen only by our staff, who check the name matches your profile, the selfie matches the
      ID's photo, it hasn't expired and you're 16 or older. Both photos are deleted as soon as they
      decide; we keep a verification ID (SSV-…), the date and the result. Never the photos, your
      document number or your date of birth. You can cover your licence or card number before you
      take the photo: we don't need it.
    </p>
  );
}

/** The ID check by Vericheck (D-25), shown only while it's offered that way (D-29). */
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
// parts show only while staff have it on in the admin portal's Settings (D-29), and only for the
// way it's done: photos staff check (D-80), or Vericheck (D-25).
function Privacy() {
  const { idCheck, idCheckMethod } = Route.useLoaderData();
  const vericheck = idCheck && idCheckMethod === "vericheck";
  const photos = idCheck && idCheckMethod === "manual";
  const support = (
    <a href={`mailto:${BRAND.supportEmail}`} className={DOC_LINK}>
      {BRAND.supportEmail}
    </a>
  );
  return (
    <DocPage title="Privacy policy" description="Last updated 21 December 2026.">
      <p>
        {BRAND.name} (salonstaff.com.au and the {BRAND.name} app for iPhone and Android) is run by{" "}
        {BRAND.company} (ABN {BRAND.abn}, ACN {BRAND.acn}), whose registered business name it is
        ("we", "us"). This policy explains what we collect, why, who sees it, who we share it with,
        how long we keep it and what you can do about it. We handle personal information under the
        Australian Privacy Principles in the Privacy Act 1988. Questions, requests and complaints:{" "}
        {support}.
      </p>

      <DocSection title="The short version">
        <ul className={DOC_LIST}>
          <li>
            We collect what you give us to find work or hire, and use it for that and to keep{" "}
            {BRAND.name} safe.
          </li>
          <li>
            We don't sell your information, show ads, send marketing, or track you across other apps
            or websites, and we don't use it to train AI.
          </li>
          <li>
            {vericheck && "We never keep images of your ID. "}
            {photos
              ? "Photos of your ID, certificates and visa details are deleted once they've been checked."
              : "Certificates and visa details are deleted once they've been checked."}
          </li>
          <li>You choose who sees your profile, and you can delete your account at any time.</li>
        </ul>
      </DocSection>

      <DocSection title="What we collect, and why">
        <p>
          <strong>Your account.</strong> Your name, email address and mobile number, and how you
          sign in. There are two kinds of account. A job seeker's is signed in to with a code to a
          verified Australian or New Zealand mobile, which helps keep out fake and overseas
          applications; salons see that mobile only if your contact settings allow. A salon's is
          signed in to with a code to your email, or with Apple or Google, which give us your name
          and email (Apple may give a private relay address instead). We don't use passwords. A
          salon account can add a phone number, which we pass on to a business when you claim its
          listing, and a photo: your salons' teams see it next to your name, and job seekers see it
          by the messages you write to them.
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
          <strong>Applications and messages.</strong> The jobs you apply for or save, what you write
          when you apply, the status of each application, and your conversations with salons.
          Messages are kept so both sides can read them, and so we can look into a report.
        </p>
        <p>
          <strong>Endorsements.</strong> When you ask someone to endorse you, you give us their name
          and email, and we send them one email asking. If they write it, we keep what they wrote,
          their job title and salon, a phone number if they give one, and whether salons may contact
          them. Referees can ask us at {support} to remove an endorsement they wrote.
        </p>
        <p>
          <strong>Using {BRAND.name}.</strong> For each device you're signed in on, the kind of
          device or browser, its IP address and when it was last used, so you can see where you're
          signed in and sign out (on your account's Security page). The app's notification token, so
          we can send you push notifications. A record of changes made to your account (what
          changed, when, and the IP address it came from), to keep accounts secure and find abuse.
        </p>
        <p>
          <strong>Who looks at your profile.</strong> When someone on a salon's team opens your full
          profile, we note the salon and the day, so we can tell you how many times salons looked
          (never which salons). When someone opens your share link, we note a scrambled code made
          from their account, or from their IP address and browser if they aren't signed in (never
          the address itself), so we can tell you how many different people opened it. Both are
          deleted after 30 days.
        </p>
        <p>
          <strong>Location.</strong> The app doesn't use your phone's location. On the website,
          "Near me" uses your browser's location only when you press it, rounded to about 1 km, to
          search near you; it isn't saved to your account.
        </p>
        <p>
          <strong>If you hire for a salon:</strong> your name, email and mobile, your role on the
          salon's team, the salon's details and ABN, what you give to claim a listing, the jobs you
          post, and what you've bought (Stripe takes card payments: we never see your card number).
          If someone invites you to a salon's team, they give us your email so we can send you the
          invitation.
        </p>
        <p>
          <strong>Salons in our directory.</strong> We keep a list of salons built from public
          business information (Overture Maps, the Australian Bureau of Statistics and the
          Australian Business Register): the business name, address, phone, email, website and ABN.
          For a sole trader that may include a person's name. We use it so salons can find and claim
          theirs, and to send claim codes to the business's own details. A salon gets a public page
          only once someone who runs it claims it. An owner can correct its details, or ask us at{" "}
          {support} to remove it.
        </p>
        <p>
          <strong>Sensitive information.</strong>{" "}
          {vericheck ? "Apart from the ID check's face template (below), we don't" : "We don't"} ask
          for sensitive information, such as your health, religion, ethnic origin, sexuality,
          political views, union membership or criminal record, and you don't need to give it.
          Please leave it out of your profile, applications and messages.
        </p>
        <p>
          <strong>Information we didn't ask for.</strong> If someone sends us information about you
          that we didn't ask for and wouldn't have collected ourselves, we delete it.
        </p>
      </DocSection>

      <DocSection
        id="checks"
        title={
          idCheck
            ? "Identity, work rights and qualification checks"
            : "Work rights and qualification checks"
        }
      >
        {vericheck && <IdCheck />}
        {photos && <IdPhotos />}
        <p>
          <strong>Work rights.</strong> You tell us whether you're a citizen, a permanent resident
          or on a visa. Visa holders email us their visa details from the Department of Home
          Affairs' VEVO service, to an address that's theirs alone. Only our staff see the email,
          and it's deleted as soon as the check is decided; we keep how your right to work was
          checked and when.
        </p>
        <p>
          <strong>Qualifications.</strong> A certificate you send is stored privately and seen only
          by our staff. It's deleted as soon as they decide; we keep the qualification's title and
          the outcome.
        </p>
        <p>
          Anything waiting for our staff is deleted after 30 days if nobody has decided. Salons see
          the badges and verification IDs, never documents.
        </p>
      </DocSection>

      <DocSection id="write-with-ai" title="Write with AI">
        <p>
          If you press "Write with AI" for your headline and about, we send the work details on your
          profile to Anthropic, whose Claude model writes a draft for you to edit. That's your first
          name, roles, years of experience, suburb and state, specialties, brands, kinds of work and
          days, how far you'll travel, your experience and qualifications, the endorsements you
          show, and your current headline and about. Never your last name, contact details, pay,
          work rights or checks. We don't keep the draft unless you save it, and Anthropic doesn't
          use it to train its models. Nothing is sent unless you press the button.
        </p>
        <p>
          Someone on a salon's team can press "Catch me up" on a conversation between their salon
          and a job seeker. We then send that conversation to Anthropic, whose Claude model sums it
          up for them: the salon's name, the first names of the people writing, the jobs it's about,
          and the messages. Never anyone's last name, profile, contact details on file or checks.
          The summary is kept in the conversation for the salon's team (owners and managers) until
          one of them deletes it, or the conversation is deleted with your account. You never see
          it, and Anthropic doesn't use it to train its models.
        </p>
        <p>We don't use anyone's information to train AI models either.</p>
      </DocSection>

      <DocSection id="automated-decisions" title="Decisions made by software">
        <p>
          Some things on {BRAND.name} are decided by our software, by rules we set, without a person
          looking at each case. Our staff keep an eye on how it works. If you think it got something
          wrong for you, write to {support} and a person will look at it.
        </p>
        <p>
          <strong>Decided by software alone:</strong>
        </p>
        <ul className={DOC_LIST}>
          <li>
            <strong>Whether you can apply for a job.</strong> You need a job seeker's account, a
            profile and a verified Australian or New Zealand mobile, and a verified qualification if
            the salon asks for one. This uses your account, profile, mobile and checks.
          </li>
          <li>
            <strong>Whether a mobile can be used to sign in.</strong> It has to be an Australian or
            New Zealand mobile, not a landline or online number (Twilio tells us which). Each number
            and email can be sent only so many codes an hour and a day.
          </li>
          <li>
            <strong>Your verification score.</strong> It adds up the checks you've passed (
            {VERIFICATION_SCORE_PARTS}, out of 100), and salons see it with your profile.
            {vericheck &&
              " Whether you pass the ID check is decided by Vericheck's software, and changing your name on your profile means doing it again."}{" "}
            {photos
              ? "ID checks, work rights and qualifications are decided by our staff, and changing your name on your profile means doing the ID check again."
              : "Work rights and qualifications are decided by our staff."}
          </li>
          <li>
            <strong>Which new jobs we tell you about:</strong> while you're open to work, jobs in a
            role you do, within the distance you'll travel from your postcode.
          </li>
          <li>
            <strong>The order of search results:</strong> featured jobs (salons pay for them) first,
            then the nearest when you search near a place, then the newest. Salons see their
            applicants newest first.
          </li>
          <li>
            <strong>For salons:</strong> whether a claim goes through and your salon counts as
            checked (the right code, sent to the listing's own email, mobile or landline; otherwise
            our staff, or the salon's owners, decide); what an unchecked salon can do (it reaches
            only the people who apply to it, inside {BRAND.name}, and can't see their numbers);
            whether you can post a job (what you've paid for); and how many people your salon can
            write to first, or see the numbers of, each day.
          </li>
        </ul>
        <p>
          <strong>Done by software to help a person decide:</strong> the verification score and
          badges, and Catch me up summaries (above), help a salon decide whom to contact or hire.
          The salon makes that decision.
        </p>
        <p>
          Reports, suspensions and the checks our staff do are decided by a person. Our software
          doesn't rank or filter applicants, or guess anything about you, such as your age, gender
          or background: the verification score is the only score salons see, and it counts only the
          checks you've passed.
        </p>
      </DocSection>

      <DocSection id="reports" title="Reports and blocks">
        <p>
          If you report a salon's messages, our staff see the reason you gave and a copy of your
          last 20 messages with that salon, kept with the report so we can look into it. The salon
          isn't told who reported it. If you block a salon, it isn't told: it just can't message you
          or see your number.
        </p>
        <p>
          If you report a job ad or a salon's page, we keep a copy of its words with the report. If
          a salon reports a job seeker, our staff see the reason, their last 20 messages with each
          other and the headline and About on their profile. A salon can also block a job seeker,
          who then can't message it or apply for its jobs. The person reported isn't told who
          reported them. Our staff don't read conversations otherwise.
        </p>
      </DocSection>

      <DocSection id="contact-form" title="Writing to us">
        <p>
          When you use our contact form, you give us what it's about, your name, your email or phone
          (or both), how you'd like us to reply, and your message. With it we note the page you sent
          it from and, if you're signed in, which account sent it. It's emailed to our support
          inbox, with replies going to the email you gave, so we can answer you. We don't save it in{" "}
          {BRAND.name} itself, send anything to the email or phone you give except our reply, or use
          it for anything else. It stays in our support inbox while we need it to help you and to
          keep a record of what we said.
        </p>
        <p>
          So the form can't be used to flood us, the website first checks you're a person when you
          aren't signed in (Cloudflare Turnstile), and we count the messages from each IP address
          and each sender for two days. We keep those counts as scrambled codes, not the addresses
          themselves.
        </p>
      </DocSection>

      <DocSection title="Who sees what">
        <ul className={DOC_LIST}>
          <li>
            <strong>Salons you apply to</strong> see your profile, your checks' badges and
            verification IDs, and your application.
          </li>
          <li>
            <strong>Other salons</strong> on {BRAND.name} can see your profile unless you set it to
            Hidden, or hide it from that salon. They can message you or see your mobile only if your
            contact settings allow.
          </li>
          <li>
            <strong>Anyone with your share link</strong> sees your public profile, but only while
            it's set to Public: your first name and last initial, photo, headline and work details.
            Never your contact details, pay or verification IDs. Search engines don't list it, but
            anyone who opens it can copy or pass on what they see, and we can't take a copy back.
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
            <strong>Our staff</strong> see what they need to run checks, answer reports and support
            requests, and keep {BRAND.name} safe.
          </li>
        </ul>
        <p>
          <strong>What a salon keeps.</strong> Our terms let salons use what you share only to hire,
          but a salon may note down or save what it saw, such as your number, outside {BRAND.name}.
          Deleting your account can't take that back: ask the salon to delete what it keeps.
        </p>
      </DocSection>

      <DocSection title="Who we share it with">
        <p>
          We share personal information only with the services that run {BRAND.name} for us, each
          for its own job, and they may use it only to do that job:
        </p>
        <ul className={DOC_LIST}>
          <li>
            <strong>Cloudflare</strong> hosts the website, the app's server and uploaded files, and
            checks it's a person, not a bot, signing in or writing to us (Turnstile).
          </li>
          <li>
            <strong>PlanetScale</strong> runs our database, in Sydney.
          </li>
          {vericheck && (
            <li>
              <strong>Vericheck</strong> does ID checks (above).
            </li>
          )}
          <li>
            <strong>Twilio</strong> sends sign-in codes and texts to your mobile, and tells us
            whether a number is a mobile.
          </li>
          <li>
            <strong>Resend</strong> sends our emails.
          </li>
          <li>
            <strong>Apple and Google</strong> sign you in if you choose them, and deliver push
            notifications (Apple's push service, and Google's Firebase Cloud Messaging on Android),
            which carry the notice's text to your phone.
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
          Australian Business Register, and we'll share information when the law requires it, or to
          protect someone from serious harm. Our accountants, lawyers and insurers see what they
          need to advise us. If {BRAND.name} is sold or passed to another business, your information
          goes with it, and we'll tell you before it's handled under a different policy. We don't
          sell personal information or share it for advertising.
        </p>
        <p>
          <strong>Outside Australia.</strong> Our database is in Australia, but Cloudflare, Twilio,
          Resend, Apple, Google, Anthropic and Stripe are based in the United States and may handle
          information there or elsewhere. We choose services that protect it as the Australian
          Privacy Principles require.
        </p>
      </DocSection>

      <DocSection id="cookies" title="Cookies and analytics">
        <p>
          The website sets one cookie to keep you signed in, and a short-lived one while you sign in
          with Apple or Google. The app keeps your sign-in in your phone's secure storage. We count
          page visits with Cloudflare Web Analytics, which uses no cookies and doesn't identify you.
          There are no advertising or tracking cookies, and no analytics in the app. Face ID or
          fingerprint unlock happens on your phone: we never receive it.
        </p>
      </DocSection>

      <DocSection id="delete-account" title="Deleting your account, and how long we keep things">
        <p>
          We keep your information while you have an account. You can delete it at any time, and it
          can't be undone:
        </p>
        <ul className={DOC_LIST}>
          <li>
            <strong>In the app:</strong> Profile, Settings, then Delete account.
          </li>
          <li>
            <strong>On the website:</strong> sign in (job seekers with their mobile), then{" "}
            <Link to="/account/security" className={DOC_LINK}>
              Account, then Security
            </Link>
            , then Delete your account. If you hire for a salon: Account, then Delete your account.
          </li>
          <li>
            <strong>By email:</strong> write to {support} from the email address on your account,
            and we'll delete it within 30 days.
          </li>
        </ul>
        <p>
          Deleting your account deletes, straight away, your profile, photos, endorsements,
          applications, conversations, reports and checks, and signs you out everywhere
          {vericheck ? "; Vericheck deletes your face template" : ""}. A salon you created is
          deleted with its jobs, and a directory listing you claimed goes back to being unclaimed.
          Messages you sent for a salon stay in that salon's conversations.
        </p>
        <p>
          We keep the record of changes to accounts (what changed, when, and from which IP address),
          with your account's ID but no profile, for as long as we need it for security and to meet
          legal obligations. Records of what a salon paid stay in our Stripe account, as tax law
          requires us to keep them. Copies in our database backups are replaced in the normal backup
          cycle. Sign-in sessions end after 60 days without use.
        </p>
      </DocSection>

      <DocSection title="Keeping it safe">
        <p>
          Everything is sent over encrypted connections and stored encrypted. Certificates and visa
          details sit in private storage only our checking staff can reach, and our staff portal
          needs a separate sign-in. No system is perfectly secure, so we can't promise ours can
          never be broken into. You can help by keeping the email and mobile you sign in with to
          yourself. If a data breach is likely to cause you serious harm, we'll tell you and the
          Office of the Australian Information Commissioner.
        </p>
      </DocSection>

      <DocSection title="Your choices and rights">
        <ul className={DOC_LIST}>
          <li>
            Look at jobs and salons without an account, and without telling us who you are. To apply
            or to hire, we need the details we ask for; without them, you can't apply or post a job.
          </li>
          <li>
            See and change most of your information on your profile and account pages. For a copy of
            everything we hold about you, or to correct something you can't change yourself, email{" "}
            {support}. It's free, and we'll answer within 30 days. We'll check it's you first,
            usually by asking you to write from the email on your account. If we can't give you
            something (the law allows that in a few cases, such as when it would expose someone
            else's information) or don't agree to a correction, we'll tell you why, and you can ask
            us to note that you disagree.
          </li>
          <li>
            Choose who sees your profile (Public, Salons only or Hidden), hide it from particular
            salons, and choose how salons may contact you.
          </li>
          <li>
            Turn each kind of notification off, by push or email, in the app's Settings, or in your
            phone's settings. We don't send marketing: our emails, texts and notifications are about
            your account, your applications and messages, and the jobs you've asked to hear about.
          </li>
          <li>Ask us for this policy in another format, such as on paper, and we'll send it.</li>
          <li>
            If you're unhappy with how we've handled your information, email {support}, and we'll
            answer within 30 days. If our answer doesn't settle it, you can complain to the{" "}
            <a href="https://www.oaic.gov.au" className={DOC_LINK}>
              Office of the Australian Information Commissioner
            </a>
            .
          </li>
        </ul>
      </DocSection>

      <DocSection title="Age">
        <p>
          {BRAND.name} is for people 16 and older (see the{" "}
          <Link to="/terms" search={true} className={DOC_LINK}>
            terms of use
          </Link>
          ). We don't knowingly collect information about anyone younger; if we learn we have, we
          delete it.
        </p>
      </DocSection>

      <DocSection title="Changes">
        <p>
          If we change this policy in a way that matters, we'll tell you by email or in the app
          before the change applies. The date at the top says when it last changed.
        </p>
      </DocSection>
    </DocPage>
  );
}
