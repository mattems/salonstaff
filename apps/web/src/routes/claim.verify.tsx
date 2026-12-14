import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { BrandError, BrandNotice } from "@/components/brand/field";
import { FormPage, Sheet, WrongKindSheet } from "@/components/brand/form-page";
import { pill } from "@/components/brand/pill";
import { useAction } from "@/components/form";
import { api, type Schemas, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";
import { forgetMe, requireSignedIn } from "@/lib/session";

interface VerifySearch {
  token?: string | undefined;
}

/**
 * The link in a claim email (D-04). It works only for the account that started the claim. In the
 * brand (D-71).
 */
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
    <FormPage overline="Claim a listing" title="Confirm you run this business">
      {!token ? (
        <BrandNotice tone="destructive">
          This link is missing its code. Open the link from the email again.
        </BrandNotice>
      ) : done && !done.salon ? (
        <BrandNotice title="We've asked the salon's owners">
          It's already managed on Salon Staff, so one of its owners needs to say yes. We'll email
          you when they do. If none answers in a week, Salon Staff decide.
        </BrandNotice>
      ) : done?.salon ? (
        <>
          <BrandNotice title={`${done.salon.name} is yours`}>You can post jobs now.</BrandNotice>
          <Link
            to="/employer/$salonId"
            params={{ salonId: done.salon.id }}
            className={cn(pill("light", "solid", "lg"), "w-full")}
          >
            Open {done.salon.name}
          </Link>
        </>
      ) : me.kind !== "salon" ? (
        <WrongKindSheet
          me={me}
          what="Claiming a listing"
          here={`/claim/verify?token=${encodeURIComponent(token)}`}
        />
      ) : (
        <Sheet>
          <p className="text-[15px] text-stone-600 leading-normal">
            You're signed in as {me.email}. Confirm to finish claiming the listing. This must be the
            account that started the claim.
          </p>
          <BrandError message={action.message} />
          <button
            type="button"
            disabled={action.pending}
            className={cn(pill("light", "solid", "lg"), "w-full")}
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
            {action.pending ? "Confirming…" : "Confirm and manage the listing"}
          </button>
        </Sheet>
      )}
    </FormPage>
  );
}
