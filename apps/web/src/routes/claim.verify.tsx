import { Button } from "@salonstaff/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@salonstaff/ui/components/card";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { FormMessage, useAction } from "@/components/form";
import { Notice, Page } from "@/components/page";
import { WrongKind } from "@/components/wrong-kind";
import { api, type Schemas, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";
import { forgetMe, requireSignedIn } from "@/lib/session";

interface VerifySearch {
  token?: string | undefined;
}

/** The link in a claim email (D-04). It works only for the account that started the claim. */
export const Route = createFileRoute("/claim/verify")({
  validateSearch: (search: Record<string, unknown>): VerifySearch => ({
    token: typeof search.token === "string" ? search.token.slice(0, 200) : undefined,
  }),
  beforeLoad: ({ context, location }) => ({
    me: requireSignedIn(context.me, location.href, "employer"),
  }),
  head: () => privatePage("Confirm your claim"),
  component: ConfirmClaim,
});

function ConfirmClaim() {
  const { token } = Route.useSearch();
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const action = useAction();
  const [done, setDone] = useState<Schemas["ClaimConfirmed"] | null>(null);
  return (
    <Page width="narrow">
      <Card>
        <CardHeader>
          <CardTitle>Confirm you run this business</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!token ? (
            <Notice tone="destructive">
              This link is missing its code. Open the link from the email again.
            </Notice>
          ) : done && !done.salon ? (
            <Notice title="We've asked the salon's owners">
              It's already managed on Salon Staff, so one of its owners needs to say yes. We'll
              email you when they do. If none answers in a week, Salon Staff decide.
            </Notice>
          ) : done?.salon ? (
            <>
              <Notice title={`${done.salon.name} is yours`}>You can post jobs now.</Notice>
              <Button asChild>
                <Link to="/employer/$salonId" params={{ salonId: done.salon.id }}>
                  Open {done.salon.name}
                </Link>
              </Button>
            </>
          ) : me.kind !== "salon" ? (
            <WrongKind
              me={me}
              what="Claiming a listing"
              here={`/claim/verify?token=${encodeURIComponent(token)}`}
            />
          ) : (
            <>
              <p className="text-sm">
                You're signed in as {me.email}. Confirm to finish claiming the listing. This must be
                the account that started the claim.
              </p>
              <FormMessage message={action.message} />
              <Button
                disabled={action.pending}
                onClick={() =>
                  action.run(async () => {
                    const result = unwrap(
                      await api.POST("/v1/claims/verify/{token}", { params: { path: { token } } }),
                    );
                    setDone(result);
                    forgetMe();
                    await router.invalidate();
                  })
                }
              >
                Confirm and manage the listing
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </Page>
  );
}
