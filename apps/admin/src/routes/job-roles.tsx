/**
 * Job roles (D-72): what salons hire for and job seekers do, in the order the website and app
 * show them. Every staff member sees them with how much each is used; owners add, change, reorder
 * and retire them. Nothing is deleted, and every change is in the audit log.
 */
import {
  JOB_ROLE_GROUPS,
  JOB_ROLE_LIMITS,
  type JobRoleGroup,
  jobsLandingPath,
  labelFor,
  roleSlugProblem,
  slugify,
} from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@salonstaff/ui/components/dialog";
import { Input } from "@salonstaff/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@salonstaff/ui/components/input-group";
import { Label } from "@salonstaff/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@salonstaff/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { ActionDialog } from "@/components/action-dialog";
import { EmptyList, FormError, PageHeader, Section } from "@/components/page";
import { ApiProblem, api, errorMessage, unwrap } from "@/lib/api";
import { can, type JobRole, jobRolesQuery, meQuery, queryClient } from "@/lib/queries";

const APP_URL = import.meta.env.VITE_APP_URL;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const reload = () => queryClient.invalidateQueries({ queryKey: jobRolesQuery.queryKey });

type RoleChange = Partial<Pick<JobRole, "label" | "slug" | "group" | "popular" | "retired">>;

const changeRole = async (value: string, body: RoleChange) =>
  unwrap(await api.PATCH("/admin/v1/job-roles/{value}", { params: { path: { value } }, body }));

export function JobRolesPage() {
  const me = useQuery(meQuery).data;
  const roles = useQuery(jobRolesQuery);
  const rows = roles.data ?? [];
  const canManage = can(me, "job_roles:manage");
  const [editing, setEditing] = useState<JobRole | "new" | null>(null);

  // Each move sends the whole order; the API refuses it if the list changed underneath.
  const reorder = useMutation({
    mutationFn: async (values: string[]) =>
      unwrap(await api.PUT("/admin/v1/job-roles/order", { body: { values } })).data,
    onSuccess: (after) => queryClient.setQueryData(jobRolesQuery.queryKey, after),
    onError: async (error) => {
      toast.error(
        error instanceof ApiProblem && error.status === 409
          ? "The roles changed since this page loaded. Here they are as they are now: move it again."
          : errorMessage(error),
      );
      await reload();
    },
  });
  const move = (index: number, by: -1 | 1) => {
    const values = rows.map((role) => role.value);
    const [moved] = values.splice(index, 1);
    if (moved === undefined) return;
    values.splice(index + by, 0, moved);
    reorder.mutate(values);
  };

  const restore = useMutation({
    mutationFn: (role: JobRole) => changeRole(role.value, { retired: false }),
    onSuccess: async (role) => {
      toast.success(`${role.label} is offered again`);
      await reload();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <>
      <PageHeader
        title="Job roles"
        description={`Offered on the website and in the app, in this order. The URL is the role's listing page. Retired roles stay on the jobs and profiles that have them.${canManage ? "" : " Only owners change them."}`}
      >
        {canManage ? (
          <Button onClick={() => setEditing("new")}>
            <Plus />
            Add role
          </Button>
        ) : null}
      </PageHeader>
      <FormError message={roles.isError ? errorMessage(roles.error) : null} />
      <Section>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                {canManage ? (
                  <TableHead>
                    <span className="sr-only">Order</span>
                  </TableHead>
                ) : null}
                <TableHead>Label</TableHead>
                <TableHead>URL</TableHead>
                <TableHead>Group</TableHead>
                <TableHead>Popular</TableHead>
                <TableHead className="text-right">Live jobs</TableHead>
                <TableHead className="text-right">Jobs</TableHead>
                <TableHead className="text-right">Profiles</TableHead>
                {canManage ? <TableHead /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((role, index) => {
                const path = jobsLandingPath({ roleSlug: role.slug });
                return (
                  <TableRow key={role.value}>
                    {canManage ? (
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${role.label} up`}
                            disabled={index === 0 || reorder.isPending}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Move ${role.label} down`}
                            disabled={index === rows.length - 1 || reorder.isPending}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown />
                          </Button>
                        </div>
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{role.label}</span>
                        {role.retired ? <Badge variant="outline">Retired</Badge> : null}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">{role.value}</div>
                    </TableCell>
                    <TableCell>
                      <a href={`${APP_URL}${path}`} target="_blank" rel="noreferrer">
                        {path}
                      </a>
                    </TableCell>
                    <TableCell>{labelFor(JOB_ROLE_GROUPS, role.group)}</TableCell>
                    <TableCell>
                      {role.popular ? <Badge variant="secondary">Popular</Badge> : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{role.live_jobs}</TableCell>
                    <TableCell className="text-right tabular-nums">{role.jobs}</TableCell>
                    <TableCell className="text-right tabular-nums">{role.profiles}</TableCell>
                    {canManage ? (
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => setEditing(role)}>
                            Edit
                            <span className="sr-only"> {role.label}</span>
                          </Button>
                          {role.retired ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={restore.isPending}
                              onClick={() => restore.mutate(role)}
                            >
                              Restore
                              <span className="sr-only"> {role.label}</span>
                            </Button>
                          ) : (
                            <RetireDialog role={role} />
                          )}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardTable>
        {roles.isSuccess && rows.length === 0 ? <EmptyList>No job roles yet.</EmptyList> : null}
      </Section>
      {editing ? (
        <RoleDialog role={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </>
  );
}

/** Retiring asks first, saying who has the role: they keep it. */
function RetireDialog({ role }: { role: JobRole }) {
  const used =
    role.live_jobs === 0 && role.profiles === 0
      ? "No live jobs or profiles have it."
      : `${plural(role.live_jobs, "live job", "live jobs")} and ${plural(role.profiles, "job seeker's profile", "job seekers' profiles")} have it, and keep it.`;
  return (
    <ActionDialog
      label={
        <>
          Retire<span className="sr-only"> {role.label}</span>
        </>
      }
      title={`Retire ${role.label}`}
      description={`It comes out of the pickers for new jobs and profiles, on the website and in the app. ${used} Its listing page stays, and you can restore it at any time.`}
      confirm="Retire"
      run={() => changeRole(role.value, { retired: true })}
      done={`${role.label} is retired`}
    />
  );
}

/** Adds a role (`role` null) or changes one. Sends only what changed. */
function RoleDialog({ role, onClose }: { role: JobRole | null; onClose: () => void }) {
  const [label, setLabel] = useState(role?.label ?? "");
  const [slug, setSlug] = useState(role?.slug ?? "");
  // A new role's slug follows its label until it's typed by hand.
  const [slugTyped, setSlugTyped] = useState(role !== null);
  const [group, setGroup] = useState<JobRoleGroup>(role?.group ?? "hair");
  const [popular, setPopular] = useState(role?.popular ?? false);
  const [tried, setTried] = useState(false);

  const fields = { label: label.trim(), slug: slug.trim(), group, popular };
  const save = useMutation({
    mutationFn: async () => {
      if (!role) return unwrap(await api.POST("/admin/v1/job-roles", { body: fields }));
      return changeRole(role.value, {
        ...(fields.label !== role.label ? { label: fields.label } : {}),
        ...(fields.slug !== role.slug ? { slug: fields.slug } : {}),
        ...(fields.group !== role.group ? { group: fields.group } : {}),
        ...(fields.popular !== role.popular ? { popular: fields.popular } : {}),
      });
    },
    onSuccess: async (saved) => {
      await reload();
      if (role) toast.success(`${saved.label} saved`);
      else {
        toast.success(`${saved.label} added`, {
          description: "It's at the end of the list: move it up to where it belongs.",
        });
      }
      onClose();
    },
  });

  // The API's own word on a field, until that field changes (each change resets it).
  const problem = save.error instanceof ApiProblem ? save.error : null;
  const apiSays = (path: "label" | "slug") =>
    problem?.errors.find((error) => error.path === path)?.message ?? null;
  const labelError = (tried && !fields.label ? "Give the role a label" : null) ?? apiSays("label");
  const slugError = (tried || fields.slug ? roleSlugProblem(fields.slug) : null) ?? apiSays("slug");
  const otherError =
    save.error && !apiSays("label") && !apiSays("slug") ? errorMessage(save.error) : null;
  const changed =
    !role ||
    fields.label !== role.label ||
    fields.slug !== role.slug ||
    group !== role.group ||
    popular !== role.popular;
  // Editing, a new slug: the old one redirects to it.
  const oldSlug = role && fields.slug !== role.slug && !slugError ? role.slug : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!fields.label || roleSlugProblem(fields.slug)) return;
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{role ? `Edit ${role.label}` : "Add a job role"}</DialogTitle>
            <DialogDescription>
              {role
                ? "Changes show on the website straight away, and in the app the next time it loads, on the jobs and profiles that have it too."
                : "Offered on the website straight away, and in the app the next time it loads. It goes at the end of the list."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-label">Label</Label>
            <Input
              id="role-label"
              value={label}
              maxLength={JOB_ROLE_LIMITS.labelMax}
              aria-invalid={labelError ? true : undefined}
              aria-describedby={labelError ? "role-label-error" : undefined}
              onChange={(event) => {
                save.reset();
                setLabel(event.target.value);
                if (!slugTyped) setSlug(slugify(event.target.value, JOB_ROLE_LIMITS.slugMax));
              }}
            />
            {labelError ? (
              <p id="role-label-error" className="text-sm text-destructive">
                {labelError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-slug">URL</Label>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>/jobs/</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="role-slug"
                value={slug}
                maxLength={JOB_ROLE_LIMITS.slugMax}
                aria-invalid={slugError ? true : undefined}
                aria-describedby="role-slug-note"
                onChange={(event) => {
                  save.reset();
                  setSlugTyped(true);
                  setSlug(event.target.value);
                }}
              />
            </InputGroup>
            {slugError ? (
              <p id="role-slug-note" className="text-sm text-destructive">
                {slugError}
              </p>
            ) : oldSlug ? (
              <p id="role-slug-note" className="text-sm text-muted-foreground">
                The old address, {jobsLandingPath({ roleSlug: oldSlug })}, will keep redirecting to
                the new one for good, and no other role can take it.
              </p>
            ) : (
              <p id="role-slug-note" className="text-sm text-muted-foreground">
                The role's listing page.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-group">Group</Label>
            <Select
              value={group}
              onValueChange={(value) => {
                save.reset();
                setGroup(value as JobRoleGroup);
              }}
            >
              <SelectTrigger id="role-group" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {JOB_ROLE_GROUPS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">The heading it sits under in pickers.</p>
          </div>
          <Label htmlFor="role-popular" className="flex items-start gap-3 font-normal">
            <Checkbox
              id="role-popular"
              checked={popular}
              className="mt-0.5"
              onCheckedChange={(on) => {
                save.reset();
                setPopular(on === true);
              }}
            />
            <span className="grid gap-0.5">
              <span className="font-medium">Popular</span>
              <span className="text-sm text-muted-foreground">
                Under the home page's search, and first in a listing's filters.
              </span>
            </span>
          </Label>
          <FormError message={otherError} hint={problem?.hint} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || !changed}>
              {save.isPending ? "Saving…" : role ? "Save" : "Add role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
