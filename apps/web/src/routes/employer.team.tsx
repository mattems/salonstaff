import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@salonstaff/ui/components/alert-dialog";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@salonstaff/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@salonstaff/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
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
import { LogOut, MoreHorizontal, UserCog, UserMinus, UserPlus } from "lucide-react";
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
import { PageTabs, tabOf } from "@/components/page-tabs";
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
/** The team (D-77: in tabs): the people, and invites waiting. Owners invite from a dialog. */
const TABS = ["people", "invites"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/employer/team")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { business?: string | undefined; tab?: Tab | undefined } => ({
    // From an email's link (D-76): the business it's about. The layout makes it the one you're in.
    business: typeof search.business === "string" ? search.business : undefined,
    tab: tabOf(TABS, search.tab),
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
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const people = (
    <div className="space-y-6">
      {team.claims.length > 0 && <ClaimsCard claims={team.claims} />}
      <Card className="pt-0">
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
    </div>
  );
  const invites = (
    <div className="space-y-6">
      {team.invites.length === 0 && <p className="text-muted-foreground">No invites waiting.</p>}
      {team.invites.length > 0 && (
        <Card className="pt-0">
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
  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description={`Everyone at ${business.name}. Managers look after jobs and applicants; owners can also change salons, the team and billing.`}
        actions={
          owner && (
            <InviteButton
              onSent={() =>
                void navigate({ search: (s) => ({ ...s, tab: "invites" }), replace: true })
              }
            />
          )
        }
      />
      <PageTabs
        value={tab}
        onChange={(next) => void navigate({ search: (s) => ({ ...s, tab: next }), replace: true })}
        tabs={[
          {
            value: "people",
            label: (
              <>
                People <span className="text-muted-foreground">{team.members.length}</span>
              </>
            ),
            content: people,
          },
          {
            value: "invites",
            label: (
              <>
                Invites
                {team.invites.length > 0 && (
                  <span className="text-muted-foreground">{team.invites.length}</span>
                )}
              </>
            ),
            content: invites,
          },
        ]}
      />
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
  const [removing, setRemoving] = useState(false);
  const { business } = Route.useLoaderData();
  const path = { ...useBusinessPath(), userId: member.userId };
  const leaving = member.you;
  const who = member.name || member.email || "them";
  const remove = () =>
    run(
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
      leaving ? "You've left the business" : `${who} is off the team`,
    );
  const canRemove = canManage || member.you;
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
      <TableCell className="text-right">
        {(canManage || canRemove) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                disabled={pending}
                aria-label={`Options for ${member.you ? "you" : who}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-48">
              {canManage && (
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <UserCog aria-hidden />
                  Change role…
                </DropdownMenuItem>
              )}
              {canRemove && (
                <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}>
                  {leaving ? <LogOut aria-hidden /> : <UserMinus aria-hidden />}
                  {leaving ? "Leave the business…" : "Remove from team…"}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {canManage && <EditDialog member={member} open={editing} onOpenChange={setEditing} />}
        <AlertDialog open={removing} onOpenChange={setRemoving}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {leaving ? `Leave ${business.name}?` : `Remove ${who} from the team?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {leaving
                  ? "You'll lose access to its salons, jobs and messages. An owner can invite you back."
                  : `They'll lose access to ${business.name}'s salons, jobs and messages straight away. You can invite them again later.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{leaving ? "Stay" : "Keep them"}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => void remove()}>
                {leaving ? "Leave" : "Remove"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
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
          <DialogTitle>
            {member.you
              ? "Change your role"
              : member.name
                ? `Change ${member.name}'s role`
                : "Change their role"}
          </DialogTitle>
          <DialogDescription>
            {member.you ? "What you can do" : "What they can do"} at your business: owner or
            manager, which salons, and paying for jobs.
          </DialogDescription>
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
            Cancel invite
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

/**
 * "Invite someone" beside the page's title (owners): a dialog asking for their email and what they
 * can do. Once it's sent, the Invites tab shows it waiting.
 */
function InviteButton({ onSent }: { onSent: () => void }) {
  const router = useRouter();
  const action = useAction();
  const business = useBusinessPath();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus aria-hidden />
          Invite someone
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite someone</DialogTitle>
          <DialogDescription>They get an email with a link that lasts 7 days.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={action.submit(async (form) => {
            const { email = "" } = formText(form);
            unwrap(
              await api.POST("/v1/employer/businesses/{businessId}/team/invites", {
                params: { path: business },
                body: { email, ...accessFrom(form) },
              }),
            );
            toast.success(`Invite sent to ${email}`);
            setOpen(false);
            onSent();
            await router.invalidate();
          })}
        >
          <TextField label="Email" name="email" type="email" required error={action.errors.email} />
          <AccessFields />
          <FormMessage message={action.message} />
          <SubmitButton pending={action.pending}>Send invite</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
