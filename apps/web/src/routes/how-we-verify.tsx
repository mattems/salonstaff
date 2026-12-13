import { BRAND, SITE_SETTING_DEFAULTS } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ContactLink } from "@/components/contact";
import { Page, PageHeader } from "@/components/page";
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-semibold text-lg">{title}</h2>
      {children}
    </section>
  );
}

// The same explanation as the app's How we verify screen (D-46). It must say what the code does:
// change it with D-03, D-08 and D-25, and with the privacy policy.
function HowWeVerify() {
  const { idCheck } = Route.useLoaderData();
  return (
    <Page width="narrow">
      <PageHeader
        title="How we verify documents"
        description="What each check involves, what salons see, and what happens to your documents."
      />
      <div className="space-y-8 leading-relaxed">
        <p>
          Verification shows salons you are who you say you are, that you can work in Australia and
          that you hold the qualifications on your profile. Each check is done once and shows on
          your profile as a badge.
        </p>

        {idCheck && (
          <Section title="Identity">
            <p>
              You take a photo of your driver licence or passport and a short selfie, in the app or
              on the website. Vericheck, our identity provider, checks the document is genuine, the
              selfie matches it, you're 18 or over and the name matches your profile.
            </p>
            <p>
              The photos go to Vericheck, never to {BRAND.name}, and Vericheck deletes them once the
              check ends. We keep a verification ID, the date, the result and Vericheck's signed
              record of it: the name on the document, that you're 18 or over, and the document's
              type, issuing country and expiry. Never its number or your date of birth.
            </p>
            <p>
              Vericheck keeps a face template (numbers describing your face, not a picture) so a
              later check needs only a selfie. It's deleted when you delete your account, and after
              2 years at most.
            </p>
          </Section>
        )}

        <Section title="Right to work">
          <p>
            Tell us whether you're an Australian citizen, a permanent resident or on a visa, and our
            team checks it. On a visa, you give your visa grant number and passport country, and we
            check your work conditions in VEVO, the Australian Government's visa check.
          </p>
          <p>
            Your grant number and passport country are deleted as soon as we've decided. We keep
            only which one you are and how it was checked.
          </p>
        </Section>

        <Section title="Qualifications">
          <p>
            Send a photo or PDF of each certificate. Our team checks it against the qualification,
            institution and year on your profile.
          </p>
          <p>
            The certificate is stored privately only until we've decided, then deleted. We keep the
            qualification, the result and a verification ID.
          </p>
        </Section>

        <Section title="What salons see">
          <p>
            A badge for each check you've passed and its verification ID (like SSV-KEJ5-8UC5). Never
            your documents, photos or visa details.
          </p>
        </Section>

        <Section title="Always">
          <ul className="list-disc space-y-2 pl-5">
            <li>Documents nobody has reviewed within 30 days are deleted.</li>
            <li>
              We never judge you on your nationality, your name or where you were born: only on
              being in Australia and able to work here.
            </li>
            <li>
              More in our{" "}
              <Link to="/privacy" className="underline">
                privacy policy
              </Link>
              . Questions?{" "}
              <ContactLink subject="job_seeker" className="underline">
                Send us a message
              </ContactLink>{" "}
              or email{" "}
              <a href={`mailto:${BRAND.supportEmail}`} className="underline">
                {BRAND.supportEmail}
              </a>
              .
            </li>
          </ul>
        </Section>
      </div>
    </Page>
  );
}
