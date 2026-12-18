import { labelFor, RIGHT_TO_WORK } from "@salonstaff/shared";
import { Alert, AlertDescription } from "@salonstaff/ui/components/alert";
import { Badge } from "@salonstaff/ui/components/badge";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { DetailList, FormError } from "@/components/page";
import { VerificationScore } from "@/components/verification-score";
import { errorMessage } from "@/lib/api";
import { CHECK_KINDS, formatDate, humanize, kindLabel } from "@/lib/format";
import { jobRolesQuery, userQuery } from "@/lib/queries";

/**
 * A check's status in words. A right-to-work check that `requires_input` is a visa holder's My VEVO
 * check, waiting for their email (D-08).
 */
export const checkStatusLabel = (kind: string, status: string) =>
  kind === "right_to_work" && status === "requires_input"
    ? "Waiting for VEVO email"
    : humanize(status);

/** Their ID check has passed (Vericheck): solid, with a shield, so it stands out. */
export function IdCheckedBadge() {
  return (
    <Badge title="Their ID check passed (Vericheck)">
      <ShieldCheck />
      ID checked
    </Badge>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const variant =
    status === "verified" || status === "approved"
      ? "default"
      : status === "failed" || status === "expired" || status === "rejected"
        ? "destructive"
        : status === "not_started"
          ? "outline"
          : "secondary";
  return <Badge variant={variant}>{label ?? humanize(status)}</Badge>;
}

/**
 * Who is asking, for a review panel: their contact details, profile, bans and open flags, every
 * check they have with its status, and the salons they already manage.
 */
export function PersonReview(props: {
  title: string;
  person: { id: string; name: string; email: string | null; phone: string | null };
  /** The check being reviewed, marked in their list. */
  checkId?: string;
}) {
  const { person } = props;
  const detail = useQuery(userQuery(person.id));
  const roles = useQuery(jobRolesQuery).data ?? [];
  const d = detail.data;
  const profile = d?.profile;
  const openFlags = d?.flags.filter((flag) => !flag.resolved_at) ?? [];
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">{props.title}</h3>
      <FormError message={detail.isError ? errorMessage(detail.error) : null} />
      {d?.user.banned_at ? (
        <Alert variant="destructive">
          <AlertDescription>
            Banned {formatDate(d.user.banned_at)}: {d.user.banned_reason ?? "no reason given"}
          </AlertDescription>
        </Alert>
      ) : null}
      {openFlags.length > 0 ? (
        <Alert variant="destructive">
          <AlertDescription>
            Flagged: {openFlags.map((flag) => flag.reason).join(" · ")}
          </AlertDescription>
        </Alert>
      ) : null}
      <DetailList
        flush
        items={[
          [
            "Name",
            <Link
              key="name"
              to="/users/$userId"
              params={{ userId: person.id }}
              className="underline underline-offset-4"
            >
              {person.name || "No name"}
            </Link>,
          ],
          ["Email", person.email],
          ["Mobile", person.phone],
          ["Account", d ? kindLabel(d.user.kind) : null],
          ["Lives in", profile ? `${profile.suburb} ${profile.state} ${profile.postcode}` : null],
          ["Says they can work", profile ? labelFor(RIGHT_TO_WORK, profile.right_to_work) : null],
          [
            "Work",
            profile
              ? [
                  profile.roles
                    .map((role) => roles.find((r) => r.value === role)?.label ?? humanize(role))
                    .join(", "),
                  `${profile.years_experience} yrs`,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : null,
          ],
          [
            "Manages",
            d && d.salons.length > 0
              ? d.salons
                  .map((salon) => `${salon.name} (${salon.role === "owner" ? "owner" : "manager"})`)
                  .join(", ")
              : d
                ? "No salons"
                : null,
          ],
          ["Joined", d ? formatDate(d.user.created_at) : null],
        ]}
      />
      <h3 className="text-sm font-medium">Their verification</h3>
      {d?.user.verification ? <VerificationScore verification={d.user.verification} /> : null}
      {d ? (
        <ul className="flex flex-col gap-2 text-sm">
          {d.checks.some((other) => other.kind === "identity") ? null : (
            <li className="flex flex-wrap items-center gap-2">
              <span className="mr-auto">ID</span>
              <StatusBadge status="not_started" />
            </li>
          )}
          {d.checks.map((other) => (
            <li key={other.id} className="flex flex-wrap items-center gap-2">
              <span className="mr-auto">
                {CHECK_KINDS[other.kind] ?? other.kind}
                {other.id === props.checkId ? (
                  <span className="text-muted-foreground"> (this one)</span>
                ) : null}
                {other.kind === "identity" && other.result && "nameMatched" in other.result ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · name {other.result.nameMatched ? "matched" : "didn't match"}
                  </span>
                ) : null}
              </span>
              {other.reference ? (
                <span className="font-mono text-xs text-muted-foreground">{other.reference}</span>
              ) : null}
              <span className="text-xs text-muted-foreground">{formatDate(other.created_at)}</span>
              <StatusBadge
                status={other.status}
                label={checkStatusLabel(other.kind, other.status)}
              />
            </li>
          ))}
        </ul>
      ) : detail.isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : null}
    </div>
  );
}
