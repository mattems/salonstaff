import { BRAND, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DOC_LINK, DOC_LIST, DocPage, DocSection } from "@/components/brand/doc-page";
import { ContactLink } from "@/components/contact";
import { api } from "@/lib/api";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/how-we-verify")({
  // Whether the ID check is offered (D-29): while it's off, it isn't described.
  loader: async () => (await api.GET("/v1/site/features")).data ?? SITE_SETTING_DEFAULTS,
  head: () =>
    seo({
      title: "How we verify documents",
      description: `How ${BRAND.name} checks identity, right to work and qualifications, what salons see, and what happens to your documents.`,
      path: "/how-we-verify",
    }),
  component: HowWeVerify,
});

// The same explanation as the app's How we verify screen (D-46). It must say what the code does:
// change it with D-03, D-08, D-25 and D-80, and with the privacy policy.
function HowWeVerify() {
  const { idCheck, idCheckMethod } = Route.useLoaderData();
  return (
    <DocPage
      title="How we verify documents"
      description="What each check involves, what salons see, and what happens to your documents."
    >
      <p>
        Verification shows salons you are who you say you are, that you can work in Australia and
        that you hold the qualifications on your profile. Each check is done once and shows on your
        profile as a badge.
      </p>

      {idCheck && idCheckMethod === "manual" && (
        <DocSection title="Identity">
          <p>
            Send a photo of your ID (a driver licence, passport or photo card) and a selfie holding
            it, in the app or on the website. Our team checks the name matches your profile, the
            selfie matches the ID's photo, it hasn't expired and you're 16 or older.
          </p>
          <p>
            Only our team sees the photos. Both are deleted as soon as we've decided, and after 30
            days if we haven't. We keep a verification ID, the date and the result, never the
            photos, your document number or your date of birth. You can cover the licence or card
            number with a finger: we don't need it.
          </p>
        </DocSection>
      )}
      {idCheck && idCheckMethod === "vericheck" && (
        <DocSection title="Identity">
          <p>
            You take a photo of your driver licence or passport and a short selfie, in the app or on
            the website. Vericheck, our identity provider, checks the document is genuine, the
            selfie matches it, you're 18 or over and the name matches your profile.
          </p>
          <p>
            The photos go to Vericheck, never to {BRAND.name}, and Vericheck deletes them once the
            check ends. We keep a verification ID, the date, the result and Vericheck's signed
            record of it: the name on the document, that you're 18 or over, and the document's type,
            issuing country and expiry. Never its number or your date of birth.
          </p>
          <p>
            Vericheck keeps a face template (numbers describing your face, not a picture) so a later
            check needs only a selfie. It's deleted when you delete your account, and after 2 years
            at most.
          </p>
        </DocSection>
      )}

      <DocSection title="Right to work">
        <p>
          Tell us whether you're an Australian citizen, a permanent resident or on a visa, and our
          team checks it. On a visa, we give you an email address of your own, and you send your
          visa details to it from VEVO, the Australian Government's visa check. We only accept
          emails that really come from the Department of Home Affairs, and we never ask for your
          visa or passport number.
        </p>
        <p>
          Our team checks your work conditions and that the name matches your profile. The email is
          deleted as soon as we've decided. We keep only which one you are and how it was checked.
        </p>
      </DocSection>

      <DocSection title="Qualifications">
        <p>
          Send a photo or PDF of each certificate. Our team checks it against the qualification,
          institution and year on your profile.
        </p>
        <p>
          The certificate is stored privately only until we've decided, then deleted. We keep the
          qualification, the result and a verification ID.
        </p>
      </DocSection>

      <DocSection title="What salons see">
        <p>
          A badge for each check you've passed and its verification ID (like SSV-KEJ5-8UC5). Never
          your documents, photos or visa details.
        </p>
      </DocSection>

      <DocSection title="Always">
        <ul className={DOC_LIST}>
          <li>Documents nobody has reviewed within 30 days are deleted.</li>
          <li>
            We never judge you on your nationality, your name or where you were born: only on being
            in Australia and able to work here.
          </li>
          <li>
            More in our{" "}
            <Link to="/privacy" className={DOC_LINK}>
              privacy policy
            </Link>
            . Questions?{" "}
            <ContactLink subject="job_seeker" className={DOC_LINK}>
              Send us a message
            </ContactLink>{" "}
            or email{" "}
            <a href={`mailto:${BRAND.supportEmail}`} className={DOC_LINK}>
              {BRAND.supportEmail}
            </a>
            .
          </li>
        </ul>
      </DocSection>
    </DocPage>
  );
}
