import { CHECK_REJECT_REASONS, type CheckRejectReason, rejectionMessage } from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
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
import { Tabs, TabsList, TabsTrigger } from "@salonstaff/ui/components/tabs";
import { Textarea } from "@salonstaff/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ActionDialog } from "@/components/action-dialog";
import {
  DetailList,
  EmptyList,
  FormError,
  PageHeader,
  Section,
  useCursors,
} from "@/components/page";
import {
  checkStatusLabel,
  IdCheckedBadge,
  PersonReview,
  StatusBadge,
} from "@/components/person-review";
import { allTicked, checklistOf, needsTick, ReviewChecklist } from "@/components/review-checklist";
import { NameDiffers, vevoOf } from "@/components/vevo-name";
import { ApiProblem, api, errorMessage, unwrap } from "@/lib/api";
import { CHECK_KINDS, formatDate, humanize } from "@/lib/format";
import { type Check, checksQuery, queuesQuery, refreshAll } from "@/lib/queries";

const LABELS: Record<string, string> = {
  basis: "Basis",
  // Older visa checks, before My VEVO (D-08).
  visaGrantNumber: "Visa grant number",
  passportCountry: "Passport country",
  emailFrom: "VEVO email from",
  emailSubject: "Subject",
  receivedAt: "Received",
  title: "Qualification",
  checkedVia: "Checked via",
};

/** Shown as they are: an address, a subject. */
const VERBATIM = new Set(["emailFrom", "emailSubject"]);

const show = (key: string, value: unknown) =>
  typeof value === "string"
    ? key === "receivedAt"
      ? formatDate(value)
      : VERBATIM.has(key)
        ? value
        : humanize(value)
    : value === null || value === undefined
      ? "–"
      : String(value);

/** A My VEVO check waiting for the visa holder's email (D-08): nothing to decide yet. */
const awaitingEmail = (check: { status: string; provider: string }) =>
  check.provider === "my_vevo" && check.status === "requires_input";

const isOpen = (check: { status: string; provider: string }) =>
  check.status === "pending" || (check.status === "requires_input" && !awaitingEmail(check));

/**
 * A VEVO email that approved itself (D-78): verified already, and kept for staff to double-check
 * until they do (or for 14 days).
 */
const awaitingDoubleCheck = (check: Check) =>
  check.provider === "my_vevo" && check.status === "verified" && Boolean(check.document_url);

/** Waiting for staff: to decide, or to double-check. */
const needsYou = (check: Check) => isOpen(check) || awaitingDoubleCheck(check);

/** One line for the table: the qualification's title, the right-to-work basis, or ID photos. */
function sent(check: Check) {
  const { title, basis, passportCountry } = check.details as Record<string, unknown>;
  if (check.kind === "identity") {
    return check.document_url || check.selfie_url
      ? "Photo of their ID, and a selfie holding it"
      : "ID photos (deleted)";
  }
  if (check.provider === "my_vevo") {
    return awaitingEmail(check)
      ? "Visa · waiting for their VEVO email"
      : awaitingDoubleCheck(check)
        ? "Visa · VEVO email, approved automatically"
        : "Visa · VEVO email";
  }
  if (typeof title === "string") return title;
  if (typeof basis === "string") {
    return typeof passportCountry === "string"
      ? `${humanize(basis)} · ${passportCountry}`
      : humanize(basis);
  }
  return "–";
}

/**
 * What's worth a row in "What they sent": not an empty field. For a VEVO email, the checklist says
 * it's from Home Affairs, whose name is in it and what its PDF says, so the sender, the PDF's
 * details, and the subject when a name was read, aren't either.
 */
function detailsShown(check: Check) {
  const entries = Object.entries(check.details).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );
  if (check.provider !== "my_vevo") return entries;
  const named = Boolean(vevoOf(check)?.name.name);
  return entries.filter(
    ([key]) =>
      !["emailFrom", "vevo", "approvedAutomatically"].includes(key) &&
      !(key === "emailSubject" && named),
  );
}

/** One of a check's files, through the API so it passes the staff gate (and is audited). */
async function evidence(check: Check, which: "document" | "selfie"): Promise<Blob> {
  const options = { params: { path: { id: check.id } }, parseAs: "blob" as const };
  return unwrap(
    which === "selfie"
      ? await api.GET("/admin/v1/checks/{id}/selfie", options)
      : await api.GET("/admin/v1/checks/{id}/document", options),
  ) as unknown as Blob;
}

/** Fetches the certificate and opens it in a new tab. */
async function openDocument(check: Check) {
  const tab = window.open("", "_blank");
  try {
    const blob = await evidence(check, "document");
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (error) {
    tab?.close();
    toast.error(errorMessage(error));
  }
}

/**
 * One of an ID check's photos (D-80), shown in the panel to compare them side by side. Fetched
 * once while the panel is open (each fetch is in the audit log); click it to open it full size.
 */
function IdPhoto(props: { check: Check; which: "document" | "selfie"; label: string }) {
  const { check, which } = props;
  const photo = useQuery({
    queryKey: ["check-evidence", check.id, which],
    queryFn: () => evidence(check, which),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photo.data) return;
    const objectUrl = URL.createObjectURL(photo.data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.data]);
  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-1.5">
      <figcaption className="text-xs text-muted-foreground">{props.label}</figcaption>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" title="Open full size">
          <img
            src={url}
            alt={props.label}
            className="max-h-80 w-full rounded-md border bg-muted object-contain"
          />
        </a>
      ) : (
        <div className="flex h-48 items-center justify-center rounded-md border bg-muted p-3 text-center text-sm text-muted-foreground">
          {photo.isError ? errorMessage(photo.error) : "Loading…"}
        </div>
      )}
    </figure>
  );
}

type Decision =
  | { decision: "verified"; note: string }
  | { decision: "failed"; reason: CheckRejectReason; note: string };

const decide = async (check: Check, input: Decision) =>
  unwrap(
    await api.POST("/admin/v1/checks/{id}/decision", {
      params: { path: { id: check.id } },
      body: { ...input, note: input.note.trim() || undefined },
    }),
  );

/**
 * Approve once everything on the checklist is ticked (`ready`), or pick why it's rejected: a
 * listed reason, or Other in your own words.
 */
function DecisionForm(props: {
  check: Check;
  ready: boolean;
  toTick: boolean;
  onDecided: () => void;
}) {
  const { check } = props;
  const kind = check.kind;
  const [mode, setMode] = useState<"choose" | "reject">("choose");
  const [reason, setReason] = useState<CheckRejectReason | null>(null);
  const [note, setNote] = useState("");
  const action = useMutation({
    mutationFn: (input: Decision) => decide(check, input),
    onSuccess: async (_, input) => {
      toast.success(input.decision === "verified" ? "Check approved" : "Check rejected");
      props.onDecided();
      await refreshAll();
    },
  });
  const problem = action.error instanceof ApiProblem ? action.error : null;
  const message = reason ? rejectionMessage(kind, reason, note) : null;

  if (mode === "choose") {
    return (
      <SheetFooter className="border-t">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="approve-note">How you checked (optional)</Label>
          <Textarea
            id="approve-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={
              kind === "identity"
                ? "NSW licence, current"
                : kind === "right_to_work"
                  ? "VEVO, full work rights"
                  : "Checked with the RTO"
            }
            maxLength={500}
            rows={2}
          />
        </div>
        <FormError
          message={action.error ? errorMessage(action.error) : null}
          hint={problem?.hint}
        />
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={action.isPending || !props.ready}
            onClick={() => action.mutate({ decision: "verified", note })}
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
          {props.toTick
            ? "Tick each item on the list once you've checked it, then approve. "
            : null}
          Approving gives it a verification ID salons see. Either way{" "}
          {kind === "identity" ? "both photos are" : "the evidence is"} deleted.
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
          if (reason && message) action.mutate({ decision: "failed", reason, note });
        }}
      >
        <Label>Why it's rejected</Label>
        <RadioGroup
          value={reason ?? ""}
          onValueChange={(value) => setReason(value as CheckRejectReason)}
        >
          {[...CHECK_REJECT_REASONS[kind], { value: "other" as const, label: "Other" }].map(
            (option) => (
              <Label key={option.value} className="flex items-center gap-2 font-normal">
                <RadioGroupItem value={option.value} />
                {option.label}
              </Label>
            ),
          )}
        </RadioGroup>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reject-note">
            {reason === "other" ? "Why (told to the person)" : "Anything to add (optional)"}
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
            {message} You can send it again from your account.
          </p>
        ) : null}
        <FormError
          message={action.error ? errorMessage(action.error) : null}
          hint={problem?.hint}
        />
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
            {action.isPending ? "Working…" : "Reject check"}
          </Button>
        </div>
      </form>
    </SheetFooter>
  );
}

/**
 * A VEVO email that approved itself (D-78): it looks right, or unverify it. Either way its email is
 * deleted.
 */
function DoubleCheckForm(props: { check: Check; onDone: () => void }) {
  const { check } = props;
  const looked = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST("/admin/v1/checks/{id}/double-checked", {
          params: { path: { id: check.id } },
        }),
      ),
    onSuccess: async () => {
      toast.success("Double-checked");
      props.onDone();
      await refreshAll();
    },
  });
  const problem = looked.error instanceof ApiProblem ? looked.error : null;
  return (
    <SheetFooter className="border-t">
      <FormError message={looked.error ? errorMessage(looked.error) : null} hint={problem?.hint} />
      <div className="flex gap-2 [&>*]:flex-1">
        <Button disabled={looked.isPending} onClick={() => looked.mutate()}>
          {looked.isPending ? "Working…" : "Looks right"}
        </Button>
        <ActionDialog
          label="Unverify…"
          variant="destructive"
          destructive
          title="Unverify their right to work"
          confirm="Unverify"
          description={`It stops counting and its verification ID${check.reference ? ` (${check.reference})` : ""} goes. They're emailed your reason and asked to verify it again from their account.`}
          reason={{
            label: "Reason (sent to them)",
            placeholder: "e.g. This VEVO check is for someone else.",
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
          onDone={props.onDone}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Everything in their VEVO email passed, so they're verified already. Either way its email is
        deleted, and if nobody double-checks it, it's deleted after 14 days anyway.
      </p>
    </SheetFooter>
  );
}

function Review(props: { check: Check; position: string | null; onDecided: () => void }) {
  const { check } = props;
  const open = isOpen(check);
  const doubleCheck = awaitingDoubleCheck(check);
  // The checklist's ticks, for this check only: the panel moves on to the next one when decided.
  const [ticks, setTicks] = useState<{ id: string; ticked: boolean[] }>({
    id: check.id,
    ticked: [],
  });
  const ticked = ticks.id === check.id ? ticks.ticked : [];
  const tick = (index: number, value: boolean) => {
    const next = [...ticked];
    next[index] = value;
    setTicks({ id: check.id, ticked: next });
  };
  const items = checklistOf(check);
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>
          {CHECK_KINDS[check.kind] ?? check.kind}: {check.person.name || "No name"}
        </SheetTitle>
        <SheetDescription>
          {awaitingEmail(check) ? "Got their address" : "Sent"} {formatDate(check.submitted_at)}
          {doubleCheck ? " · approved automatically" : null}
          {props.position ? ` · ${props.position}` : null}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h3 className="mr-auto text-sm font-medium">What they sent</h3>
            <StatusBadge status={check.status} label={checkStatusLabel(check.kind, check.status)} />
          </div>
          <DetailList
            flush
            items={[
              ...detailsShown(check).map(
                ([key, value]) => [LABELS[key] ?? key, show(key, value)] as [string, string],
              ),
              ...(check.reference
                ? ([["Verification ID", check.reference]] as [string, string][])
                : []),
              ...(check.review_note ? ([["Note", check.review_note]] as [string, string][]) : []),
              ...(check.decided_at
                ? ([["Decided", formatDate(check.decided_at)]] as [string, string][])
                : []),
            ]}
          />
          {open || doubleCheck ? (
            <div className="rounded-md border p-3">
              {open ? (
                <ReviewChecklist check={check} ticked={ticked} onTick={tick} />
              ) : (
                <ReviewChecklist check={check} />
              )}
            </div>
          ) : null}
          {check.kind === "identity" && check.document_url && check.selfie_url ? (
            <div className="flex gap-3">
              <IdPhoto key={`${check.id}-id`} check={check} which="document" label="Their ID" />
              <IdPhoto
                key={`${check.id}-selfie`}
                check={check}
                which="selfie"
                label="Selfie holding it"
              />
            </div>
          ) : check.document_url ? (
            <Button variant="outline" onClick={() => openDocument(check)}>
              <FileText />
              {check.provider === "my_vevo" ? "Open the VEVO email" : "Open the document"}
            </Button>
          ) : awaitingEmail(check) ? (
            <p className="text-sm text-muted-foreground">Waiting for their VEVO email.</p>
          ) : null}
        </div>
        <Separator />
        <PersonReview title="The person" person={check.person} checkId={check.id} />
      </div>
      {open ? (
        <DecisionForm
          key={check.id}
          check={check}
          ready={allTicked(items, ticked)}
          toTick={items.some(needsTick)}
          onDecided={props.onDecided}
        />
      ) : doubleCheck ? (
        <DoubleCheckForm key={check.id} check={check} onDone={props.onDecided} />
      ) : null}
    </>
  );
}

export function ChecksPage() {
  const { show: which } = useSearch({ from: "/checks" });
  const navigate = useNavigate({ from: "/checks" });
  const status = which ?? "pending";
  const { cursor, reset, pager } = useCursors();
  const checks = useQuery(checksQuery(status, cursor));
  const queues = useQuery(queuesQuery);
  const rows = checks.data?.data ?? [];
  const [reviewing, setReviewing] = useState<Check | null>(null);
  // The row's latest copy, once a refresh brings it; the one opened if it has left the list.
  const current = reviewing ? (rows.find((row) => row.id === reviewing.id) ?? reviewing) : null;
  const waiting = rows.filter(needsYou);
  const index = current ? waiting.findIndex((row) => row.id === current.id) : -1;

  /** After a decision, on to the next one waiting, or close when there are none. */
  const next = () => {
    const after = waiting.filter((row) => row.id !== current?.id);
    setReviewing(after[Math.max(index, 0)] ?? after[0] ?? null);
  };

  return (
    <>
      <PageHeader
        title="Checks"
        description="ID photos, right-to-work and qualification checks waiting for a decision. A visa holder's comes in when their VEVO email arrives, and approves itself if everything in it passes: double-check those. ID checks by Vericheck are decided there, not here."
      >
        <Tabs
          value={status}
          onValueChange={(value) => {
            reset();
            navigate({
              search: value === "pending" ? {} : { show: value as "all" | "double_check" },
            });
          }}
        >
          <TabsList>
            <TabsTrigger value="pending">Waiting</TabsTrigger>
            <TabsTrigger value="double_check">
              Double-check
              {queues.data?.double_checks ? ` (${queues.data.double_checks})` : null}
            </TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
          </TabsList>
        </Tabs>
      </PageHeader>
      <FormError message={checks.isError ? errorMessage(checks.error) : null} />
      <Section>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Check</TableHead>
                <TableHead>What they sent</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Review</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((check) => (
                <TableRow
                  key={check.id}
                  className="cursor-pointer"
                  data-state={current?.id === check.id ? "selected" : undefined}
                  onClick={() => setReviewing(check)}
                >
                  <TableCell>
                    <div className="font-medium">
                      {check.person.name || "No name"}
                      {check.person.id_verified ? (
                        <span className="ml-2">
                          <IdCheckedBadge />
                        </span>
                      ) : null}
                    </div>
                    {check.person.email ? (
                      <div className="text-xs text-muted-foreground">{check.person.email}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {CHECK_KINDS[check.kind] ?? check.kind}
                  </TableCell>
                  <TableCell>
                    {sent(check)}
                    <NameDiffers check={check} />
                    {check.document_url ? (
                      <FileText
                        className="ml-1 inline size-3.5 text-muted-foreground"
                        aria-label="Has a document"
                      />
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(check.submitted_at)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={check.status}
                      label={checkStatusLabel(check.kind, check.status)}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant={needsYou(check) ? "default" : "outline"}
                      onClick={(event) => {
                        event.stopPropagation();
                        setReviewing(check);
                      }}
                    >
                      {isOpen(check)
                        ? "Review"
                        : awaitingDoubleCheck(check)
                          ? "Double-check"
                          : "View"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        {checks.isSuccess && rows.length === 0 ? (
          <EmptyList>
            {status === "pending"
              ? "All caught up."
              : status === "double_check"
                ? "Nothing to double-check."
                : "No checks yet."}
          </EmptyList>
        ) : null}
      </Section>
      {pager(checks.data?.next_cursor)}
      <Sheet open={current !== null} onOpenChange={(open) => (open ? null : setReviewing(null))}>
        <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
          {current ? (
            <Review
              check={current}
              position={
                index >= 0
                  ? `${index + 1} of ${waiting.length} ${status === "double_check" ? "to double-check" : "waiting"} here`
                  : null
              }
              onDecided={next}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
