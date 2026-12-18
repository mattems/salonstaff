import {
  CLAIM_REJECT_REASONS,
  type ClaimRejectReason,
  claimRejectionMessage,
  formatAbn,
} from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
import { Alert, AlertDescription } from "@salonstaff/ui/components/alert";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import { Separator } from "@salonstaff/ui/components/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@salonstaff/ui/components/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { Textarea } from "@salonstaff/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  DetailList,
  EmptyList,
  FormError,
  PageHeader,
  Section,
  useCursors,
} from "@/components/page";
import { PersonReview, StatusBadge } from "@/components/person-review";
import { ApiProblem, api, errorMessage, unwrap } from "@/lib/api";
import { confirmErrorMessage, confirmWithPasskey } from "@/lib/confirm";
import { CLAIM_STATUSES, formatDate } from "@/lib/format";
import { type Claim, claimsQuery, refreshAll } from "@/lib/queries";

const abrLink = (abn: string) =>
  `https://abr.business.gov.au/ABN/View?abn=${abn.replace(/\s+/g, "")}`;

const isOpen = (claim: Claim) =>
  claim.status === "pending_review" ||
  claim.status === "pending_email" ||
  claim.status === "pending_owners";

const PROOF: Record<Claim["method"], string> = {
  email: "Code or link sent to the listing's email",
  phone: "Code texted to the listing's mobile",
  call: "Code read out in a call to the listing's landline",
  owners: "One of the salon's owners decided",
  review: "Staff review",
};

const PROOF_SHORT: Record<Claim["method"], string> = {
  email: "Email code",
  phone: "SMS code",
  call: "Call code",
  owners: "Owners",
  review: "Staff review",
};

function AbnMatch({ claim }: { claim: Claim }) {
  if (!claim.abn_given) return null;
  if (claim.abn_matches === true) return <Badge variant="secondary">Matches the listing</Badge>;
  if (claim.abn_matches === false) {
    return <Badge variant="destructive">Listing has {formatAbn(claim.listing_abn)}</Badge>;
  }
  return <Badge variant="outline">Listing had no ABN</Badge>;
}

function AbnGiven({ claim }: { claim: Claim }) {
  if (!claim.abn_given) {
    return <span className="text-muted-foreground">None given (proved by code)</span>;
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      {formatAbn(claim.abn_given)}
      <AbnMatch claim={claim} />
      <a
        href={abrLink(claim.abn_given)}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-4"
      >
        ABR
      </a>
    </span>
  );
}

/** Approve (with a passkey), or pick why it's rejected: a listed reason, or Other in your own words. */
function DecisionForm(props: { claim: Claim; onDecided: () => void }) {
  const { claim } = props;
  const [mode, setMode] = useState<"choose" | "reject">("choose");
  const [reason, setReason] = useState<ClaimRejectReason | null>(null);
  const [note, setNote] = useState("");
  const action = useMutation({
    mutationFn: async (
      input: { decision: "approve" } | { decision: "reject"; reason: ClaimRejectReason },
    ) => {
      const extra = note.trim() ? { note: note.trim() } : {};
      if (input.decision === "approve") {
        const confirmation = await confirmWithPasskey("claim.approve", claim.id);
        return unwrap(
          await api.POST("/admin/v1/claims/{id}/approve", {
            params: { path: { id: claim.id } },
            body: { ...extra, confirmation },
          }),
        );
      }
      return unwrap(
        await api.POST("/admin/v1/claims/{id}/reject", {
          params: { path: { id: claim.id } },
          body: { reason: input.reason, ...extra },
        }),
      );
    },
    onSuccess: async (_, input) => {
      toast.success(input.decision === "approve" ? "Claim approved" : "Claim rejected");
      props.onDecided();
      await refreshAll();
    },
  });
  const problem = action.error instanceof ApiProblem ? action.error : null;
  const error = action.error ? (
    <FormError message={confirmErrorMessage(action.error)} hint={problem?.hint} />
  ) : null;
  const message = reason ? claimRejectionMessage(reason, note) : null;

  if (mode === "choose") {
    return (
      <SheetFooter className="border-t">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="approve-note">How you confirmed it (optional)</Label>
          <Textarea
            id="approve-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Called the salon on its listed number"
            maxLength={500}
            rows={2}
          />
        </div>
        {error}
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={action.isPending || claim.salon.has_owner}
            onClick={() => action.mutate({ decision: "approve" })}
          >
            {action.isPending ? "Working…" : "Approve"}
          </Button>
          <Button
            variant="destructive"
            className="flex-1"
            disabled={action.isPending}
            onClick={() => {
              action.reset();
              setNote("");
              setMode("reject");
            }}
          >
            Reject…
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {claim.salon.has_owner
            ? "This listing already has an owner: they can add this person from their team page."
            : "Approving asks for your passkey. They become the owner, with the launch free period; other open claims on it are rejected."}
        </p>
      </SheetFooter>
    );
  }

  return (
    <SheetFooter className="border-t">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason && message) action.mutate({ decision: "reject", reason });
        }}
      >
        <Label>Why it's rejected</Label>
        <RadioGroup
          value={reason ?? ""}
          onValueChange={(value) => setReason(value as ClaimRejectReason)}
        >
          {[...CLAIM_REJECT_REASONS, { value: "other" as const, label: "Other" }].map((option) => (
            <Label key={option.value} className="flex items-center gap-2 font-normal">
              <RadioGroupItem value={option.value} />
              {option.label}
            </Label>
          ))}
        </RadioGroup>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reject-note">
            {reason === "other" ? "Why (told to them)" : "Anything to add (optional)"}
          </Label>
          <Textarea
            id="reject-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={400}
            rows={2}
          />
        </div>
        {message ? (
          <p className="rounded-md bg-muted p-3 text-sm">
            <span className="text-muted-foreground">They're told: </span>
            {message}
          </p>
        ) : null}
        {error}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => {
              action.reset();
              setReason(null);
              setNote("");
              setMode("choose");
            }}
          >
            Back
          </Button>
          <Button
            type="submit"
            variant="destructive"
            className="flex-1"
            disabled={action.isPending || !message}
          >
            {action.isPending ? "Working…" : "Reject claim"}
          </Button>
        </div>
      </form>
    </SheetFooter>
  );
}

function Review(props: { claim: Claim; position: string | null; onDecided: () => void }) {
  const { claim } = props;
  const open = isOpen(claim);
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>{claim.salon.name}</SheetTitle>
        <SheetDescription>
          {claim.salon.suburb}, {claim.salon.state} · claimed {formatDate(claim.created_at)}
          {props.position ? ` · ${props.position}` : null}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
        {open ? (
          <Alert>
            <AlertDescription>
              An ABN is public, so also confirm the person is genuine: call the salon on its listed
              number, or check their name on the ABR, the salon's website or Instagram.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h3 className="mr-auto text-sm font-medium">The claim</h3>
            <StatusBadge status={claim.status} />
          </div>
          <DetailList
            flush
            items={[
              ["Their contact", `${claim.contact_name} · ${claim.contact_phone}`],
              ["ABN given", <AbnGiven key="abn" claim={claim} />],
              ["Registered name", claim.abr_name ?? "Not looked up"],
              ["Proof", PROOF[claim.method]],
              ...(claim.decision_note
                ? ([["Decision note", claim.decision_note]] as [string, string][])
                : []),
              ...(claim.decided_at
                ? ([["Decided", formatDate(claim.decided_at)]] as [string, string][])
                : []),
            ]}
          />
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">The listing</h3>
          <DetailList
            flush
            items={[
              [
                "Salon",
                <Link
                  key="salon"
                  to="/salons/$salonId"
                  params={{ salonId: claim.salon.id }}
                  className="underline underline-offset-4"
                >
                  {claim.salon.name}
                </Link>,
              ],
              ["Listing email", claim.salon.email],
              ["Listing phone", claim.salon.phone],
              ["Listing ABN", claim.listing_abn ? formatAbn(claim.listing_abn) : null],
              ["Owner", claim.salon.has_owner ? "Already has one" : "Unclaimed"],
            ]}
          />
        </div>
        <Separator />
        <PersonReview title="Who is claiming" person={claim.claimant} />
      </div>
      {open ? <DecisionForm key={claim.id} claim={claim} onDecided={props.onDecided} /> : null}
    </>
  );
}

export function ClaimsPage() {
  const { show } = useSearch({ from: "/claims" });
  const navigate = useNavigate({ from: "/claims" });
  const status = show === "all" ? "all" : "open";
  const { cursor, reset, pager } = useCursors();
  const claims = useQuery(claimsQuery(status, cursor));
  const rows = claims.data?.data ?? [];
  const [reviewing, setReviewing] = useState<Claim | null>(null);
  // The row's latest copy, once a refresh brings it; the one opened if it has left the list.
  const current = reviewing ? (rows.find((row) => row.id === reviewing.id) ?? reviewing) : null;
  const waiting = rows.filter(isOpen);
  const index = current ? waiting.findIndex((row) => row.id === current.id) : -1;

  /** After a decision, on to the next open one, or close when there are none. */
  const next = () => {
    const after = waiting.filter((row) => row.id !== current?.id);
    setReviewing(after[Math.max(index, 0)] ?? after[0] ?? null);
  };

  return (
    <>
      <PageHeader
        title="Listing claims"
        description="Salon owners asking to manage a directory listing. Claims proven by a code or the email link are approved automatically; the rest wait here."
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            reset();
            navigate({ search: status === "all" ? {} : { show: "all" } });
          }}
        >
          {status === "all" ? "Show open only" : "Show all"}
        </Button>
      </PageHeader>
      <FormError message={claims.isError ? errorMessage(claims.error) : null} />
      <Section>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Salon</TableHead>
                <TableHead>Claimed by</TableHead>
                <TableHead>ABN</TableHead>
                <TableHead>Proof</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Review</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((claim) => (
                <TableRow
                  key={claim.id}
                  className="cursor-pointer"
                  data-state={current?.id === claim.id ? "selected" : undefined}
                  onClick={() => setReviewing(claim)}
                >
                  <TableCell>
                    <div className="font-medium">{claim.salon.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {claim.salon.suburb}, {claim.salon.state}
                      {claim.salon.has_owner ? " · has an owner" : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>{claim.claimant.name || claim.contact_name}</div>
                    {claim.claimant.email ? (
                      <div className="text-xs text-muted-foreground">{claim.claimant.email}</div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {claim.abn_given ? (
                      <div className="flex flex-col items-start gap-1">
                        <span className="whitespace-nowrap">{formatAbn(claim.abn_given)}</span>
                        <AbnMatch claim={claim} />
                      </div>
                    ) : (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{PROOF_SHORT[claim.method]}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(claim.created_at)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        claim.status === "rejected"
                          ? "destructive"
                          : isOpen(claim)
                            ? "outline"
                            : "secondary"
                      }
                    >
                      {CLAIM_STATUSES[claim.status] ?? claim.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant={isOpen(claim) ? "default" : "outline"}
                      onClick={(event) => {
                        event.stopPropagation();
                        setReviewing(claim);
                      }}
                    >
                      {isOpen(claim) ? "Review" : "View"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        {claims.isSuccess && rows.length === 0 ? (
          <EmptyList>{status === "open" ? "No open claims." : "No claims yet."}</EmptyList>
        ) : null}
      </Section>
      {pager(claims.data?.next_cursor)}
      <Sheet open={current !== null} onOpenChange={(open) => (open ? null : setReviewing(null))}>
        <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
          {current ? (
            <Review
              claim={current}
              position={index >= 0 ? `${index + 1} of ${waiting.length} open here` : null}
              onDecided={next}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
