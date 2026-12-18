import { CardTable } from "@salonstaff/ui/card-table";
import { Alert, AlertDescription, AlertTitle } from "@salonstaff/ui/components/alert";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@salonstaff/ui/components/tabs";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { ActionDialog } from "@/components/action-dialog";
import { CopyButton } from "@/components/copy-button";
import { DetailList, EmptyList, FormError, PageHeader, Section } from "@/components/page";
import { checkStatusLabel, IdCheckedBadge, StatusBadge } from "@/components/person-review";
import { Private } from "@/components/private";
import { ProfileSheet, SignIns } from "@/components/seeker-profile";
import { VerificationScore } from "@/components/verification-score";
import { api, errorMessage, unwrap } from "@/lib/api";
import { confirmWithPasskey } from "@/lib/confirm";
import { CHECK_KINDS, formatDate, formatRelative, humanize, kindLabel } from "@/lib/format";
import {
  can,
  localStaffQuery,
  meQuery,
  refreshAll,
  type UserDetail,
  userQuery,
} from "@/lib/queries";
import { AuditLog } from "./audit";

const APP_URL = import.meta.env.VITE_APP_URL;

function Flags({ detail, canFlag }: { detail: UserDetail; canFlag: boolean }) {
  const resolve = useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.POST("/admin/v1/flags/{id}/resolve", { params: { path: { id } } })),
    onSuccess: async () => {
      await refreshAll();
      toast.success("Flag resolved");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Section
      title="Flags"
      description="Notes for the team (reported by a salon, a suspicious profile). A flag blocks nothing; a ban does."
      action={
        canFlag ? (
          <ActionDialog
            label="Add flag"
            title="Flag this person"
            reason={{
              label: "Reason",
              placeholder: "e.g. reported by a salon for no-shows",
              required: true,
            }}
            run={async (reason) =>
              unwrap(
                await api.POST("/admin/v1/users/{id}/flags", {
                  params: { path: { id: detail.user.id } },
                  body: { reason },
                }),
              )
            }
            done="Flag added"
          />
        ) : null
      }
    >
      {detail.flags.length === 0 ? (
        <EmptyList>No flags.</EmptyList>
      ) : (
        <ul className="divide-y">
          {detail.flags.map((flag) => (
            <li key={flag.id} className="flex items-start justify-between gap-3 p-4 text-sm">
              <div className={flag.resolved_at ? "text-muted-foreground" : undefined}>
                <p>{flag.reason}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(flag.created_at)}
                  {flag.resolved_at ? ` · resolved ${formatDate(flag.resolved_at)}` : ""}
                </p>
              </div>
              {!flag.resolved_at && canFlag ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={resolve.isPending}
                  onClick={() => resolve.mutate(flag.id)}
                >
                  Resolve
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/**
 * Signs the website in: a form post from this tab, so the cookie lands on the website, which then
 * opens. In this tab: a new one is a popup, which some browsers block or open as a plain GET.
 */
function openWebsiteAs(url: string, token: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  const field = document.createElement("input");
  field.type = "hidden";
  field.name = "token";
  field.value = token;
  form.append(field);
  document.body.append(form);
  form.submit();
}

/**
 * Local development only (the API's route is a 404 anywhere else): use the website, or the app,
 * exactly as this person. Each sign-in is a new session of theirs, recorded in the audit log.
 */
function LogInAs({ detail }: { detail: UserDetail }) {
  const local = useQuery(localStaffQuery);
  const me = useQuery(meQuery).data;
  const { user } = detail;
  const signIn = useMutation({
    mutationFn: async (_where: "website" | "app") =>
      unwrap(
        await api.POST("/admin/v1/users/{id}/sign-in-as", { params: { path: { id: user.id } } }),
      ),
    onSuccess: (session, where) => {
      if (where === "website") openWebsiteAs(session.sign_in_url, session.token);
      else void refreshAll();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (!local.isSuccess || !can(me, "users:ban") || user.banned_at) return null;
  const forApp = signIn.variables === "app" ? signIn.data : undefined;
  const openApp = forApp ? `xcrun simctl openurl booted '${forApp.app_url}'` : null;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed p-3">
      <Button
        variant="outline"
        disabled={signIn.isPending}
        onClick={() => signIn.mutate("website")}
      >
        Log in as {user.name || user.email || "them"}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={signIn.isPending}
        onClick={() => signIn.mutate("app")}
      >
        Log in as them in the app
      </Button>
      <p className="text-xs text-muted-foreground">
        Local development only. The website opens here, signed in as them; for the app you get a
        link for the simulator. Recorded in the audit log.
      </p>
      {openApp ? (
        <div className="grid gap-1 text-xs">
          <span className="text-muted-foreground">
            With a development build open in the simulator, run:
          </span>
          <span className="flex items-start gap-1">
            <code className="min-w-0 break-all font-mono">{openApp}</code>
            <CopyButton value={openApp} label="Copy the command" />
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            Or use their bearer token
            <CopyButton value={forApp?.token ?? ""} label="Copy their bearer token" />
          </span>
        </div>
      ) : null}
    </div>
  );
}

function Actions({ detail }: { detail: UserDetail }) {
  const me = useQuery(meQuery).data;
  const navigate = useNavigate();
  const { user } = detail;
  const userPath = { params: { path: { id: user.id } } };

  return (
    <Section title="Actions">
      <div className="flex flex-col gap-3 p-4">
        <LogInAs detail={detail} />
        {can(me, "users:ban") ? (
          <>
            {user.banned_at ? (
              <ActionDialog
                label="Lift ban"
                variant="default"
                title="Lift the ban"
                description="They can sign in again."
                run={async () => unwrap(await api.POST("/admin/v1/users/{id}/unban", userPath))}
                done="Ban lifted"
              />
            ) : (
              <ActionDialog
                label="Ban account"
                destructive
                title="Ban this account"
                description="Signs them out everywhere and stops them signing in. Salons stop seeing their applications; an owner's jobs are hidden. Asks for your passkey."
                reason={{
                  label: "Reason",
                  placeholder: "e.g. fake profile, scam ads",
                  required: true,
                  hint: "Recorded in the audit log.",
                }}
                run={async (reason) => {
                  const confirmation = await confirmWithPasskey("user.ban", user.id);
                  return unwrap(
                    await api.POST("/admin/v1/users/{id}/ban", {
                      ...userPath,
                      body: { reason, confirmation },
                    }),
                  );
                }}
                done="Account banned"
              />
            )}
            <ActionDialog
              label="Sign out everywhere"
              title="Sign out of every device"
              description={`Ends their ${detail.active_sessions} open sessions. They can sign in again.`}
              run={async () =>
                unwrap(await api.POST("/admin/v1/users/{id}/sign-out-everywhere", userPath))
              }
              done="Signed out everywhere"
            />
          </>
        ) : null}
        {can(me, "users:delete") ? (
          <ActionDialog
            label="Delete account"
            destructive
            title="Delete this account permanently"
            description="Removes their account, profile, pictures, applications and checks. Where they were the last owner, a salon they made is deleted with its jobs and a directory listing they claimed goes back to unclaimed. This can't be undone. Asks for your passkey."
            reason={{
              label: "Reason",
              placeholder: "e.g. asked us to delete it",
              required: true,
              hint: "Recorded in the audit log.",
            }}
            run={async (reason) => {
              const confirmation = await confirmWithPasskey("user.delete", user.id);
              return unwrap(
                await api.DELETE("/admin/v1/users/{id}", {
                  ...userPath,
                  body: { reason, confirmation },
                }),
              );
            }}
            done="Account deleted"
            onDone={() => navigate({ to: "/users" })}
          />
        ) : null}
        {!can(me, "users:ban") && !can(me, "users:delete") ? (
          <p className="text-sm text-muted-foreground">Your staff role can't change people.</p>
        ) : null}
      </div>
    </Section>
  );
}

/** What a decided check found, in words: what's left of it is minimal (D-03). */
function resultOf(check: UserDetail["checks"][number]): string {
  const r = check.result;
  if (!r) return "–";
  if (check.kind === "qualification") {
    return [r.title, r.institution, r.year].filter(Boolean).map(String).join(" · ") || "–";
  }
  if (check.kind === "right_to_work") {
    const basis = typeof r.basis === "string" ? humanize(r.basis) : null;
    const via = typeof r.checkedVia === "string" ? `checked via ${r.checkedVia}` : null;
    return [basis, via].filter(Boolean).join(" · ") || "–";
  }
  if (typeof r.nameMatched === "boolean") {
    return r.nameMatched ? "Name matched the profile" : "Name didn't match the profile";
  }
  return "–";
}

/** Their score, every check they've had, unverifying one, and resetting them all. */
function Checks({ detail }: { detail: UserDetail }) {
  const me = useQuery(meQuery).data;
  const { user } = detail;
  const canReview = can(me, "checks:review");
  return (
    <Section
      title="Checks"
      description="Only verification IDs and minimal results are kept once decided. Evidence waiting for a decision is in the Checks queue."
      action={
        canReview && detail.checks.length > 0 ? (
          <ActionDialog
            label="Reset all"
            variant="outline"
            destructive
            title="Reset their verifications"
            description={`Clears all ${detail.checks.length} of their checks (ID, right to work, qualifications), so they're not verified and can verify again. Their verification IDs go too. They aren't told. Recorded in the audit log.`}
            reason={{
              label: "Reason (optional)",
              placeholder: "e.g. verified the wrong person, testing",
              required: false,
            }}
            run={async (reason) =>
              unwrap(
                await api.POST("/admin/v1/users/{id}/reset-verifications", {
                  params: { path: { id: user.id } },
                  body: reason ? { reason } : {},
                }),
              )
            }
            done="Verifications reset"
          />
        ) : null
      }
    >
      {user.verification ? (
        <div className="border-b p-4">
          <VerificationScore verification={user.verification} />
        </div>
      ) : null}
      {detail.checks.length === 0 ? (
        <EmptyList>No checks started.</EmptyList>
      ) : (
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Check</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Verification ID</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.checks.map((check) => {
                const kind = CHECK_KINDS[check.kind] ?? check.kind;
                return (
                  <TableRow key={check.id}>
                    <TableCell className="font-medium">{kind}</TableCell>
                    <TableCell>
                      <StatusBadge
                        status={check.status}
                        label={checkStatusLabel(check.kind, check.status)}
                      />
                    </TableCell>
                    <TableCell className="whitespace-normal text-sm">
                      {resultOf(check)}
                      {check.review_note ? (
                        <div className="text-xs text-muted-foreground">{check.review_note}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{check.reference ?? "–"}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDate(check.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      {check.status === "pending" ? (
                        <Button asChild size="sm" variant="outline">
                          <Link to="/checks">Review</Link>
                        </Button>
                      ) : canReview && check.status === "verified" ? (
                        <ActionDialog
                          label="Unverify…"
                          variant="outline"
                          destructive
                          title={`Unverify their ${kind.toLowerCase() === "id" ? "ID" : kind.toLowerCase()}`}
                          confirm="Unverify"
                          description={`It stops counting and its verification ID${check.reference ? ` (${check.reference})` : ""} goes. They're emailed your reason and asked to verify it again from their account.${check.kind === "identity" ? " Vericheck forgets them, so their next ID check starts afresh." : ""}`}
                          reason={{
                            label: "Reason (sent to them)",
                            placeholder:
                              "e.g. The name on your certificate doesn't match your profile.",
                            required: true,
                            hint: "They get it as you write it. Recorded in the audit log.",
                          }}
                          run={async (reason) =>
                            unwrap(
                              await api.POST("/admin/v1/checks/{id}/unverify", {
                                params: { path: { id: check.id } },
                                body: { reason },
                              }),
                            )
                          }
                          done="Check unverified, and they've been told"
                        />
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardTable>
      )}
    </Section>
  );
}

function Applications({ detail }: { detail: UserDetail }) {
  return (
    <Section title="Applications">
      {detail.applications.length === 0 ? (
        <EmptyList>No applications.</EmptyList>
      ) : (
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job</TableHead>
                <TableHead>Salon</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Applied</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.applications.map((application) => (
                <TableRow key={application.id}>
                  <TableCell>
                    <a href={`${APP_URL}${application.job.path}`} target="_blank" rel="noreferrer">
                      {application.job.title}
                    </a>
                  </TableCell>
                  <TableCell>
                    <Link to="/salons/$salonId" params={{ salonId: application.salon.id }}>
                      {application.salon.name}
                    </Link>
                  </TableCell>
                  <TableCell>{humanize(application.status)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatRelative(application.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
      )}
    </Section>
  );
}

export type UserTab = "details" | "applications" | "audit";

export function validateUserSearch(search: Record<string, unknown>): { tab?: UserTab } {
  return search.tab === "applications" || search.tab === "audit" ? { tab: search.tab } : {};
}

export function UserPage() {
  const { userId } = useParams({ from: "/users/$userId" });
  const { tab = "details" } = useSearch({ from: "/users/$userId" });
  const navigate = useNavigate({ from: "/users/$userId" });
  const me = useQuery(meQuery).data;
  const detail = useQuery(userQuery(userId));
  const d = detail.data;
  if (detail.isError) return <FormError message={errorMessage(detail.error)} />;
  if (!d) return null;
  const { user, profile } = d;
  const seeker = user.kind === "seeker";
  // A salon account never applies: no Applications tab for it.
  const current = !seeker && tab === "applications" ? "details" : tab;

  return (
    <>
      <p className="text-sm">
        {seeker ? (
          <Link to="/job-seekers" className="text-muted-foreground hover:underline">
            ← Job seekers
          </Link>
        ) : (
          <Link to="/users" className="text-muted-foreground hover:underline">
            ← People
          </Link>
        )}
      </p>
      <PageHeader
        title={user.name || "No name yet"}
        description={`${kindLabel(user.kind)} · joined ${formatDate(user.created_at)}`}
      >
        {user.id_verified ? <IdCheckedBadge /> : null}
        {user.app_review ? (
          <Badge
            variant="outline"
            title="App Review's account: a job seeker without a mobile, since the reviewer can't get an SMS"
          >
            App Review account
          </Badge>
        ) : null}
      </PageHeader>
      {user.banned_at ? (
        <Alert variant="destructive">
          <AlertTitle>Banned {formatDate(user.banned_at)}</AlertTitle>
          <AlertDescription>
            {user.banned_reason ? `${user.banned_reason}. ` : ""}They can't sign in
            {user.kind === "salon"
              ? " and their salons' jobs are hidden"
              : " and salons no longer see their applications"}
            .
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Tabs
          value={current}
          onValueChange={(value) =>
            navigate({ search: value === "details" ? {} : { tab: value as UserTab } })
          }
          className="min-w-0 gap-5"
        >
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            {seeker ? (
              <TabsTrigger value="applications">Applications ({d.applications.length})</TabsTrigger>
            ) : null}
            <TabsTrigger value="audit">Audit log</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="flex flex-col gap-5">
            <Section title="Account" action={<ProfileSheet detail={d} />}>
              <DetailList
                items={[
                  [
                    "Email",
                    user.email ? (
                      <span key="email" className="flex items-center gap-1">
                        <Private label="email address">{user.email}</Private>
                        <CopyButton value={user.email} label="Copy their email address" />
                      </span>
                    ) : null,
                  ],
                  [
                    seeker ? "Mobile" : "Phone",
                    user.phone ? (
                      <span key="phone" className="flex items-center gap-1">
                        <Private label={seeker ? "mobile" : "phone number"}>{user.phone}</Private>
                        <CopyButton value={user.phone} label="Copy their number" />
                      </span>
                    ) : null,
                  ],
                  [
                    "ID",
                    <span key="id" className="flex items-center gap-1 font-mono text-xs">
                      {user.id}
                      <CopyButton value={user.id} label="Copy their ID" />
                    </span>,
                  ],
                  ["Open sessions", d.active_sessions],
                  ...(seeker
                    ? ([
                        [
                          "Job seeker profile",
                          profile ? `${profile.first_name} ${profile.last_name}` : "None yet",
                        ],
                      ] as [string, string][])
                    : []),
                ]}
              />
            </Section>

            <Flags detail={d} canFlag={can(me, "users:flag")} />

            {d.salons.length > 0 ? (
              <Section title={d.salons.length === 1 ? "Salon" : "Salons"}>
                <ul className="divide-y">
                  {d.salons.map((salon) => (
                    <li key={salon.id} className="flex flex-wrap items-center gap-2 p-4 text-sm">
                      <Link
                        to="/salons/$salonId"
                        params={{ salonId: salon.id }}
                        className="font-medium"
                      >
                        {salon.name}
                      </Link>
                      <span className="text-muted-foreground">
                        {salon.suburb}, {salon.state}
                      </span>
                      {salon.status !== "active" ? (
                        <Badge variant="destructive">{humanize(salon.status)}</Badge>
                      ) : null}
                      <Badge variant="outline">
                        {salon.role === "owner" ? "Owner" : "Manager"}
                      </Badge>
                      {salon.source === "directory" ? (
                        <Badge variant="outline">Claimed listing</Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            {seeker ? <Checks detail={d} /> : null}

            <SignIns detail={d} />
          </TabsContent>

          {seeker ? (
            <TabsContent value="applications">
              <Applications detail={d} />
            </TabsContent>
          ) : null}

          <TabsContent value="audit">
            <Section title="Audit log" description="Everything recorded about them, the last year.">
              <div className="flex flex-col gap-3 p-4">
                <AuditLog target={user.id} days={365} />
              </div>
            </Section>
          </TabsContent>
        </Tabs>
        <aside className="flex flex-col gap-5">
          <Actions detail={d} />
        </aside>
      </div>
    </>
  );
}
