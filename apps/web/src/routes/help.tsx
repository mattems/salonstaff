import { BRAND, HELP_PATH } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLink } from "@/components/contact";
import { Page, PageHeader } from "@/components/page";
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
    <Page width="narrow">
      <PageHeader
        title="Help and contact"
        description={`Questions about ${BRAND.name}, or something not working? We're here to help.`}
      />
      <div className="space-y-8 leading-relaxed">
        <section className="space-y-3">
          <h2 className="font-semibold text-lg">Contact support</h2>
          <p>
            Send us a message, and tell us what you were doing and what happened. We'll reply by
            email or phone, whichever you choose.
          </p>
          <Button asChild>
            <ContactLink>Contact us</ContactLink>
          </Button>
          <p className="text-muted-foreground text-sm">
            Or email{" "}
            <a href={`mailto:${BRAND.supportEmail}`} className="underline">
              {BRAND.supportEmail}
            </a>{" "}
            from the address on your account.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold text-lg">More information</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <Link to="/how-we-verify" className="underline">
                How we verify documents
              </Link>
              : what each check involves and what happens to your documents.
            </li>
            <li>
              <Link to="/terms" className="underline">
                Terms of use
              </Link>
            </li>
            <li>
              <Link to="/privacy" className="underline">
                Privacy policy
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </Page>
  );
}
