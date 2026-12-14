import { BRAND, HELP_PATH } from "@salonstaff/shared";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DOC_LINK, DOC_LIST, DocPage, DocSection } from "@/components/brand/doc-page";
import { pill } from "@/components/brand/pill";
import { ContactLink } from "@/components/contact";
import { seo } from "@/lib/seo";

// The address is `HELP_PATH` in packages/shared/src/urls.ts: the app links to it.
export const Route = createFileRoute("/help")({
  head: () =>
    seo({
      title: "Help and contact",
      description: `How to get help with ${BRAND.name}: contact support, how verification works, and our terms and privacy policy.`,
      path: HELP_PATH,
    }),
  component: Help,
});

function Help() {
  return (
    <DocPage
      overline="Help"
      title="Help and contact"
      description={`Questions about ${BRAND.name}, or something not working? We're here to help.`}
    >
      <DocSection title="Contact support">
        <p>
          Send us a message, and tell us what you were doing and what happened. We'll reply by email
          or phone, whichever you choose.
        </p>
        <div className="pt-2">
          <ContactLink className={pill("light", "solid", "lg")}>Contact us</ContactLink>
        </div>
        <p className="text-sm text-stone-600">
          Or email{" "}
          <a href={`mailto:${BRAND.supportEmail}`} className={DOC_LINK}>
            {BRAND.supportEmail}
          </a>{" "}
          from the address on your account.
        </p>
      </DocSection>

      <DocSection title="More information">
        <ul className={DOC_LIST}>
          <li>
            <Link to="/how-we-verify" className={DOC_LINK}>
              How we verify documents
            </Link>
            : what each check involves and what happens to your documents.
          </li>
          <li>
            <Link to="/terms" className={DOC_LINK}>
              Terms of use
            </Link>
          </li>
          <li>
            <Link to="/privacy" className={DOC_LINK}>
              Privacy policy
            </Link>
          </li>
          <li>
            <Link to="/data-sources" className={DOC_LINK}>
              Data sources
            </Link>
            : the open data the salon directory is built from.
          </li>
        </ul>
      </DocSection>
    </DocPage>
  );
}
