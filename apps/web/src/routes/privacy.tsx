import { createFileRoute } from "@tanstack/react-router";
import { Page, PageHeader } from "@/components/page";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () =>
    seo({
      title: "Privacy",
      description:
        "How Salon Staff handles your data: identity checks, work rights, qualifications and your profile.",
      path: "/privacy",
    }),
  component: Privacy,
});

// A draft: to be reviewed against the Privacy Act 1988 (APPs) before launch.
function Privacy() {
  return (
    <Page width="narrow">
      <PageHeader title="Privacy" description="Draft: to be finalised before launch." />
      <div className="space-y-4 leading-relaxed">
        <p>
          Salon Staff verifies job seekers so salons can trust who they're hiring. Here's what that
          means for your data.
        </p>
        <p>
          <strong>Identity checks</strong> are performed by our verification provider. We receive
          the outcome and the name on your ID. We do not store images of your ID or selfie.
        </p>
        <p>
          <strong>Work rights</strong> are checked with your consent. Salons see the result (for
          example “Work rights verified”), not your visa details.
        </p>
        <p>
          <strong>Qualification documents</strong> you upload are stored privately and only viewed
          by our review team.
        </p>
        <p>
          <strong>Your profile</strong> is shared with salons you apply to. You can delete your
          account and all associated data at any time from your profile page or the app.
        </p>
        <p>
          <strong>Writing with AI.</strong> If you choose “Write with AI” for your headline and
          about, we send the work details on your profile to Anthropic, whose Claude model writes a
          draft for you to edit. That’s your first name, roles, suburb and state, skills,
          availability, experience, qualifications and the endorsements you show. Never your last
          name, contact details, pay or work rights. We don’t keep the draft unless you save it, and
          Anthropic doesn’t use it to train its models. Nothing is sent unless you press the button.
        </p>
        <p>
          <strong>Reporting a salon.</strong> If you report a salon’s messages, our team sees a copy
          of your last 20 messages with that salon, kept with the report so we can look into it. The
          salon isn’t told who reported it.
        </p>
      </div>
    </Page>
  );
}
