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

/** The link in a team invite email (D-11): see what it's for, sign in, accept. In the brand (D-71). */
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

function AcceptInvite() {
  const invite = Route.useLoaderData();
  const { token } = Route.useSearch();
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  const action = useAction();
  const here = `/invite?token=${encodeURIComponent(token ?? "")}`;
  if (!invite) {
    return (
      <FormPage overline="Salon team" title="Join a salon">
        <BrandNotice tone="destructive" title="This invite is invalid or has expired">
          Ask the salon's owner to invite you again.
        </BrandNotice>
      </FormPage>
    );
  }
  return (
    <FormPage
      overline="Salon team"
      title={`Join ${invite.salon.name}`}
      lead={
        <>
          {invite.invitedBy ?? "The salon's owner"} invited {invite.email} to help run{" "}
          {invite.salon.name} ({invite.salon.suburb} {invite.salon.state}) as {ROLE[invite.role]}.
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
