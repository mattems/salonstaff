import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppLink } from "@/components/app-link";
import { BrandError, BrandNotice } from "@/components/brand/field";
import { FormPage, Sheet, WrongKindSheet } from "@/components/brand/form-page";
import { pill } from "@/components/brand/pill";
import { useAction } from "@/components/form";
import { api, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";
import { forgetMe, signInPath } from "@/lib/session";

interface InviteSearch {
  token?: string | undefined;
}

/**
 * The link in a team invite email (D-11, D-76): see the business and salons it's for, sign in,
 * accept. In the brand (D-71).
 */
export const Route = createFileRoute("/invite")({
  validateSearch: (search: Record<string, unknown>): InviteSearch => ({
    token: typeof search.token === "string" ? search.token.slice(0, 200) : undefined,
  }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    if (!deps.token) return null;
    const result = await api.GET("/v1/invites/{token}", {
      params: { path: { token: deps.token } },
    });
    return result.response.ok ? unwrap(result) : null;
  },
  head: () => privatePage("Join a salon"),
  component: AcceptInvite,
});

const ROLE = { owner: "an owner", manager: "a manager" } as const;

type Invite = NonNullable<ReturnType<typeof Route.useLoaderData>>;

/** The salons the invite reaches (D-76), in words. */
function reachOf({ salons, allSalons }: Pick<Invite, "salons" | "allSalons">): string {
  const place = (s: Invite["salons"][number]) => `${s.name} (${s.suburb} ${s.state})`;
  const [first] = salons;
  if (salons.length === 1 && first) return `running ${place(first)}`;
  if (allSalons) return `at all ${salons.length} of its salons`;
  return `at ${salons.map(place).join(", ")}`;
}

function AcceptInvite() {
  const invite = Route.useLoaderData();
  const { token } = Route.useSearch();
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  const action = useAction();
  const here = `/invite?token=${encodeURIComponent(token ?? "")}`;
  if (!invite) {
    return (
      <FormPage title="Join a salon">
        <BrandNotice tone="destructive" title="This invite is invalid or has expired">
          Ask the business's owner to invite you again.
        </BrandNotice>
      </FormPage>
    );
  }
  return (
    <FormPage
      title={`Join ${invite.business.name}`}
      lead={
        <>
          {invite.invitedBy ?? "The owner"} invited {invite.email} to join {invite.business.name} as{" "}
          {ROLE[invite.role]}, {reachOf(invite)}
          {invite.role === "manager" && invite.canPay && ", and to pay for jobs"}.
        </>
      }
    >
      {!me ? (
        <AppLink
          href={signInPath(here, "employer")}
          className={cn(pill("light", "solid", "lg"), "w-full")}
        >
          Sign in to accept
        </AppLink>
      ) : me.kind !== "salon" ? (
        <WrongKindSheet me={me} what="Joining a salon's team" here={here} />
      ) : (
        <Sheet>
          <p className="text-[15px] text-stone-600">You're signed in as {me.email}.</p>
          <BrandError message={action.message} />
          <button
            type="button"
            disabled={action.pending}
            className={cn(pill("light", "solid", "lg"), "w-full")}
            onClick={() =>
              action.run(async () => {
                const salon = unwrap(
                  await api.POST("/v1/invites/{token}/accept", {
                    params: { path: { token: token ?? "" } },
                  }),
                );
                forgetMe();
                await navigate({ to: "/employer/$salonId", params: { salonId: salon.id } });
              })
            }
          >
            {action.pending ? "Joining…" : "Accept and join"}
          </button>
        </Sheet>
      )}
    </FormPage>
  );
}
