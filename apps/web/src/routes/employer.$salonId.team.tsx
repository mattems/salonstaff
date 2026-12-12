import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { CardTable } from "@/components/card-table";
import {
  FormMessage,
  formText,
  SelectField,
  SubmitButton,
  TextField,
  useAction,
} from "@/components/form";
import { PageHeader } from "@/components/page";
import { PersonAvatar } from "@/components/person-avatar";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { layoutData } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";
import { forgetMe } from "@/lib/session";

/**
 * A salon's team (D-11): owners and managers, invites, and people asking to be owners (D-62),
 * whom an owner approves or declines. Owners change it; anyone can leave.
 */
export const Route = createFileRoute("/employer/$salonId/team")({
  loader: async ({ params, parentMatchPromise }) => {
    const [salon, team] = await Promise.all([
      layoutData(parentMatchPromise),
      api.GET("/v1/employer/salons/{salonId}/team", {
        params: { path: { salonId: params.salonId } },
      }),
    ]);
    return { salon, team: unwrap(team) };
  },
  head: () => privatePage("Team"),
  component: Team,
});

const ROLES = [
  { value: "manager", label: "Manager" },
  { value: "owner", label: "Owner" },
] as const;
const ROLE = { owner: "Owner", manager: "Manager" } as const;

function Team() {
  const { salon, team } = Route.useLoaderData();
  const owner = salon.role === "owner";
  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description="Managers handle jobs and applicants. Owners also run details, billing and the team."
      />
      {team.claims.length > 0 && <ClaimsCard claims={team.claims} />}
      <Card>
        <CardHeader>
          <CardTitle>People</CardTitle>
        </CardHeader>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {team.members.map((member) => (
                <MemberRow key={member.userId} member={member} canManage={owner} />
              ))}
            </TableBody>
          </Table>
        </CardTable>
      </Card>
      {owner && <InviteCard />}
      {team.invites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Invites waiting</CardTitle>
          </CardHeader>
          <CardTable>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Link expires</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {team.invites.map((invite) => (
                  <InviteRow key={invite.id} invite={invite} canManage={owner} />
                ))}
              </TableBody>
            </Table>
          </CardTable>
        </Card>
      )}
    </div>
  );
}

/** Runs a change, then reloads the page's data; a refusal (e.g. the last owner) is a toast. */
function useChange() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const run = async (change: () => Promise<unknown>, done: string) => {
    setPending(true);
    try {
      await change();
      toast.success(done);
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  };
  return { pending, run };
}

function MemberRow({ member, canManage }: { member: Schemas["TeamMember"]; canManage: boolean }) {
  const { salonId } = Route.useParams();
  const navigate = useNavigate();
  const { pending, run } = useChange();
  const path = { salonId, userId: member.userId };
  const setRole = (role: "owner" | "manager") =>
    run(
      async () =>
        unwrap(
          await api.PATCH("/v1/employer/salons/{salonId}/team/{userId}", {
            params: { path },
            body: { role },
          }),
        ),
      "Role changed",
    );
  const remove = async () => {
    const leaving = member.you;
    if (!window.confirm(leaving ? "Leave this salon?" : `Take ${member.name} off the team?`)) {
      return;
    }
    await run(
      async () => {
        unwrap(
          await api.DELETE("/v1/employer/salons/{salonId}/team/{userId}", { params: { path } }),
        );
        if (leaving) {
          forgetMe();
          await navigate({ to: "/employer" });
        }
      },
      leaving ? "You've left the salon" : "Taken off the team",
    );
  };
  return (
    <TableRow>
      <TableCell className="font-medium">
        <span className="flex items-center gap-2">
          <PersonAvatar name={member.name} photoUrl={member.photoUrl} />
          {member.name || "–"} {member.you && <Badge variant="secondary">You</Badge>}
        </span>
      </TableCell>
      <TableCell>{member.email ?? "Mobile only"}</TableCell>
      <TableCell>{ROLE[member.role]}</TableCell>
      <TableCell>{formatDate(member.joinedAt)}</TableCell>
      <TableCell>
        {/* Side by side when there's room, one above the other when the card is narrow. */}
        <div className="flex flex-wrap justify-end gap-2">
          {canManage && (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setRole(member.role === "owner" ? "manager" : "owner")}
            >
              {member.role === "owner" ? "Make manager" : "Make owner"}
            </Button>
          )}
          {(canManage || member.you) && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={remove}>
              {member.you ? "Leave" : "Remove"}
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

/** People who proved they can reach the business, asking to be owners (D-62). */
function ClaimsCard({ claims }: { claims: Schemas["OwnerClaim"][] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Asking to be owners</CardTitle>
        <CardDescription>
          They asked to manage this salon as an owner. Approve them only if they run it with you. If
          nobody answers in a week, Salon Staff decide.
        </CardDescription>
      </CardHeader>
      <CardTable>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email and phone</TableHead>
              <TableHead>Asked</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {claims.map((claim) => (
              <ClaimRow key={claim.id} claim={claim} />
            ))}
          </TableBody>
        </Table>
      </CardTable>
    </Card>
  );
}

function ClaimRow({ claim }: { claim: Schemas["OwnerClaim"] }) {
  const { salonId } = Route.useParams();
  const { pending, run } = useChange();
  const answer = (to: "approve" | "decline") =>
    run(
      async () =>
        unwrap(
          await api.POST(`/v1/employer/salons/{salonId}/team/claims/{claimId}/${to}`, {
            params: { path: { salonId, claimId: claim.id } },
          }),
        ),
      to === "approve" ? `${claim.name} is now an owner` : "Declined",
    );
  return (
    <TableRow>
      <TableCell className="font-medium">{claim.name}</TableCell>
      <TableCell className="text-muted-foreground">
        {[claim.email, claim.phone].filter(Boolean).join(", ")}
      </TableCell>
      <TableCell>{formatDate(claim.createdAt)}</TableCell>
      <TableCell className="space-x-2 text-right">
        <Button size="sm" disabled={pending} onClick={() => answer("approve")}>
          Approve
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => answer("decline")}>
          Decline
        </Button>
      </TableCell>
    </TableRow>
  );
}

function InviteRow({ invite, canManage }: { invite: Schemas["TeamInvite"]; canManage: boolean }) {
  const { salonId } = Route.useParams();
  const { pending, run } = useChange();
  return (
    <TableRow>
      <TableCell>{invite.email}</TableCell>
      <TableCell>{ROLE[invite.role]}</TableCell>
      <TableCell>{formatDate(invite.expiresAt)}</TableCell>
      <TableCell className="text-right">
        {canManage && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              run(
                async () =>
                  unwrap(
                    await api.DELETE("/v1/employer/salons/{salonId}/team/invites/{inviteId}", {
                      params: { path: { salonId, inviteId: invite.id } },
                    }),
                  ),
                "Invite cancelled",
              )
            }
          >
            Cancel
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

function InviteCard() {
  const { salonId } = Route.useParams();
  const router = useRouter();
  const action = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite someone</CardTitle>
        <CardDescription>They get an email with a link that lasts 7 days.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
          onSubmit={action.submit(
            async (form) => {
              const { email = "", role = "manager" } = formText(form);
              unwrap(
                await api.POST("/v1/employer/salons/{salonId}/team/invites", {
                  params: { path: { salonId } },
                  body: { email, role: role as "owner" | "manager" },
                }),
              );
              toast.success(`Invite sent to ${email}`);
              await router.invalidate();
            },
            { reset: true },
          )}
        >
          <TextField label="Email" name="email" type="email" required error={action.errors.email} />
          <SelectField label="Role" name="role" options={ROLES} defaultValue="manager" />
          <SubmitButton pending={action.pending}>Send invite</SubmitButton>
        </form>
        <FormMessage message={action.message} />
      </CardContent>
    </Card>
  );
}
