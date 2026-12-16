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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@salonstaff/ui/components/dialog";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import { toast } from "sonner";
import { CardTable } from "@/components/card-table";
import {
  CheckboxField,
  CheckboxGroup,
  FormError,
  FormMessage,
  formList,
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
import { forBusiness, layoutData, useSalons } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";
import { forgetMe } from "@/lib/session";

/**
 * The team of the business you're working in (D-76): owners and managers, the salons each reaches
 * and who can pay, invites, and people asking to be owners of one of its salons (D-62). Owners
 * change it; anyone can leave.
 */
export const Route = createFileRoute("/employer/team")({
  validateSearch: (search: Record<string, unknown>): { business?: string | undefined } => ({
    // From an email's link (D-76): the business it's about. The layout makes it the one you're in.
    business: typeof search.business === "string" ? search.business : undefined,
  }),
  loader: async (context) => {
    const team = await forBusiness(context, async (businessId) =>
      businessId
        ? api.GET("/v1/employer/businesses/{businessId}/team", {
            params: { path: { businessId } },
          })
        : null,
    );
    const { business } = await layoutData(context.parentMatchPromise);
    if (!business || !team || team.response.status === 404) throw redirect({ to: "/employer" });
    return { business, team: unwrap(team) };
  },
  head: () => privatePage("Team"),
  component: Team,
});

const ROLES = [
  { value: "manager", label: "Manager" },
  { value: "owner", label: "Owner" },
] as const;
const ROLE = { owner: "Owner", manager: "Manager" } as const;

type Role = "owner" | "manager";

/** The business whose team this is, for its routes. */
const useBusinessPath = () => ({ businessId: Route.useLoaderData().business.id });
interface Access {
  role: Role;
  salonIds: string[] | null;
  canPay: boolean;
}

function Team() {
  const { business, team } = Route.useLoaderData();
  const owner = business.role === "owner";
  const several = business.salons > 1;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description={`Everyone at ${business.name}. Managers handle jobs and applicants at the salons they reach. Owners also run the salons, the team and billing.`}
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
                {several && <TableHead>Salons</TableHead>}
                <TableHead>Can pay</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {team.members.map((member) => (
                <MemberRow
                  key={member.userId}
                  member={member}
                  canManage={owner}
                  several={several}
                />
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
                  {several && <TableHead>Salons</TableHead>}
                  <TableHead>Can pay</TableHead>
                  <TableHead>Link expires</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {team.invites.map((invite) => (
                  <InviteRow key={invite.id} invite={invite} canManage={owner} several={several} />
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

/** "All salons", or the names of the ones they reach. */
function SalonNames({ ids }: { ids: string[] | null }) {
  const salons = useSalons();
  if (ids === null) return <span>All salons</span>;
  const names = ids.map((id) => salons.find((s) => s.id === id)?.name).filter(Boolean);
  return <span>{names.length ? names.join(", ") : "None"}</span>;
}

function MemberRow({
  member,
  canManage,
  several,
}: {
  member: Schemas["TeamMember"];
  canManage: boolean;
  several: boolean;
}) {
  const navigate = useNavigate();
  const { pending, run } = useChange();
  const [editing, setEditing] = useState(false);
  const path = { ...useBusinessPath(), userId: member.userId };
  const remove = async () => {
    const leaving = member.you;
    if (!window.confirm(leaving ? "Leave this business?" : `Take ${member.name} off the team?`)) {
      return;
    }
    await run(
      async () => {
        unwrap(
          await api.DELETE("/v1/employer/businesses/{businessId}/team/{userId}", {
            params: { path },
          }),
        );
        if (leaving) {
          forgetMe();
          await navigate({ to: "/employer" });
        }
      },
      leaving ? "You've left the business" : "Taken off the team",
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
      {several && (
        <TableCell>
          <SalonNames ids={member.salonIds} />
        </TableCell>
      )}
      <TableCell>{member.canPay ? "Yes" : "No"}</TableCell>
      <TableCell>
        {/* Side by side when there's room, one above the other when the card is narrow. */}
        <div className="flex flex-wrap justify-end gap-2">
          {canManage && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => setEditing(true)}>
              Change
            </Button>
          )}
          {(canManage || member.you) && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={remove}>
              {member.you ? "Leave" : "Remove"}
            </Button>
          )}
        </div>
        {canManage && <EditDialog member={member} open={editing} onOpenChange={setEditing} />}
      </TableCell>
    </TableRow>
  );
}

/** An owner changes what someone can do: their role, salons and whether they can pay. */
function EditDialog({
  member,
  open,
  onOpenChange,
}: {
  member: Schemas["TeamMember"];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const action = useAction();
  const business = useBusinessPath();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{member.name || member.email || "Team member"}</DialogTitle>
          <DialogDescription>What they can do at your business.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={action.submit(async (form) => {
            const access = accessFrom(form);
            unwrap(
              await api.PATCH("/v1/employer/businesses/{businessId}/team/{userId}", {
                params: { path: { ...business, userId: member.userId } },
                body: access,
              }),
            );
            toast.success("Saved");
            onOpenChange(false);
            await router.invalidate();
          })}
        >
          <AccessFields initial={member} />
          <FormMessage message={action.message} />
          <SubmitButton pending={action.pending}>Save</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** What the access fields say: an owner reaches every salon and can pay. */
function accessFrom(form: FormData): Access {
  const { role = "manager", reach = "all", canPay } = formText(form);
  if (role === "owner") return { role: "owner", salonIds: null, canPay: true };
  const salonIds = reach === "some" ? formList(form, "salonIds") : null;
  if (salonIds && salonIds.length === 0) throw new FormError("Tick at least one salon.");
  return { role: "manager", salonIds, canPay: canPay === "on" };
}

/**
 * Role, then for a manager the salons they reach (all of them, or the ones ticked) and whether
 * they can pay. Read back with `accessFrom`.
 */
function AccessFields({ initial }: { initial?: Access }) {
  const salons = useSalons();
  const [role, setRole] = useState<Role>(initial?.role ?? "manager");
  const [reach, setReach] = useState<"all" | "some">(
    initial?.salonIds && initial.role === "manager" ? "some" : "all",
  );
  const id = useId();
  return (
    <>
      <SelectField
        label="Role"
        name="role"
        options={ROLES}
        value={role}
        onChange={(event) => setRole(event.target.value as Role)}
        hint={
          role === "owner"
            ? "Owners reach every salon, run the team and billing, and can pay."
            : "Managers handle jobs and applicants."
        }
      />
      {role === "manager" && salons.length > 1 && (
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 font-medium text-sm">Salons</legend>
          <RadioGroup
            name="reach"
            value={reach}
            onValueChange={(value) => setReach(value as "all" | "some")}
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="all" id={`${id}-all`} />
              <Label htmlFor={`${id}-all`} className="font-normal">
                All salons, including ones added later
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="some" id={`${id}-some`} />
              <Label htmlFor={`${id}-some`} className="font-normal">
                Only these
              </Label>
            </div>
          </RadioGroup>
          {reach === "some" && (
            <div className="pl-6">
              <CheckboxGroup
                label="Which salons"
                name="salonIds"
                options={salons.map((s) => ({ value: s.id, label: s.name }))}
                defaultValues={initial?.salonIds ?? []}
              />
            </div>
          )}
        </fieldset>
      )}
      {role === "manager" && (
        <CheckboxField
          name="canPay"
          label="Can pay for jobs with the business's card"
          defaultChecked={initial?.canPay ?? false}
        />
      )}
    </>
  );
}

/** People who proved they can reach the business, asking to be owners (D-62). */
function ClaimsCard({ claims }: { claims: Schemas["OwnerClaim"][] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Asking to be owners</CardTitle>
        <CardDescription>
          They claimed one of your salons. Approve them only if they run the business with you:
          they'll be an owner of every salon. If nobody answers in a week, Salon Staff decide.
        </CardDescription>
      </CardHeader>
      <CardTable>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Salon</TableHead>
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
  const { pending, run } = useChange();
  const business = useBusinessPath();
  const answer = (to: "approve" | "decline") =>
    run(
      async () =>
        unwrap(
          await api.POST(`/v1/employer/businesses/{businessId}/team/claims/{claimId}/${to}`, {
            params: { path: { ...business, claimId: claim.id } },
          }),
        ),
      to === "approve" ? `${claim.name} is now an owner` : "Declined",
    );
  return (
    <TableRow>
      <TableCell className="font-medium">{claim.name}</TableCell>
      <TableCell>{claim.salon.name}</TableCell>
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

function InviteRow({
  invite,
  canManage,
  several,
}: {
  invite: Schemas["TeamInvite"];
  canManage: boolean;
  several: boolean;
}) {
  const { pending, run } = useChange();
  const business = useBusinessPath();
  return (
    <TableRow>
      <TableCell>{invite.email}</TableCell>
      <TableCell>{ROLE[invite.role]}</TableCell>
      {several && (
        <TableCell>
          <SalonNames ids={invite.salonIds} />
        </TableCell>
      )}
      <TableCell>{invite.canPay ? "Yes" : "No"}</TableCell>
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
                    await api.DELETE(
                      "/v1/employer/businesses/{businessId}/team/invites/{inviteId}",
                      {
                        params: { path: { ...business, inviteId: invite.id } },
                      },
                    ),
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
  const router = useRouter();
  const action = useAction();
  const business = useBusinessPath();
  // A new set of fields after each invite: back to a manager at every salon.
  const [sent, setSent] = useState(0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite someone</CardTitle>
        <CardDescription>They get an email with a link that lasts 7 days.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid max-w-lg gap-4"
          onSubmit={action.submit(
            async (form) => {
              const { email = "" } = formText(form);
              unwrap(
                await api.POST("/v1/employer/businesses/{businessId}/team/invites", {
                  params: { path: business },
                  body: { email, ...accessFrom(form) },
                }),
              );
              toast.success(`Invite sent to ${email}`);
              setSent((n) => n + 1);
              await router.invalidate();
            },
            { reset: true },
          )}
        >
          <TextField label="Email" name="email" type="email" required error={action.errors.email} />
          <AccessFields key={sent} />
          <FormMessage message={action.message} />
          <div>
            <SubmitButton pending={action.pending}>Send invite</SubmitButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
