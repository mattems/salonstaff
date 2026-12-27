import { REPORT_REASONS } from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
import { Alert, AlertDescription } from "@salonstaff/ui/components/alert";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import { Label } from "@salonstaff/ui/components/label";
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
import { cn } from "@salonstaff/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import {
  DetailList,
  EmptyList,
  FormError,
  PageHeader,
  Section,
  useCursors,
} from "@/components/page";
import { ApiProblem, api, errorMessage, unwrap } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { type Report, refreshAll, reportsQuery } from "@/lib/queries";

const REASONS: Record<string, string> = Object.fromEntries(
  REPORT_REASONS.map((r) => [r.value, r.label]),
);

const OUTCOMES: Record<NonNullable<Report["outcome"]>, string> = {
  actioned: "Acted on",
  dismissed: "No action",
};

const ABOUT: Record<Report["about"], string> = {
  messages: "Messages",
  job: "Job ad",
  salon: "Salon page",
  job_seeker: "Job seeker",
};

/** Who or what was reported. */
const subject = (report: Report) => {
  if (report.about === "job_seeker") return report.job_seeker?.name || "A job seeker";
  if (report.about === "job") return report.job?.title ?? report.copy?.title ?? "A job ad";
  return report.salon.name;
};

const isOpen = (report: Report) => report.decided_at === null;

/** Record what was done: act on it from its own page first, then mark it acted on. */
function DecisionForm(props: { report: Report; onDecided: () => void }) {
  const { report } = props;
  const [note, setNote] = useState("");
  const action = useMutation({
    mutationFn: async (outcome: "actioned" | "dismissed") =>
      unwrap(
        await api.POST("/admin/v1/reports/{id}/decision", {
          params: { path: { id: report.id } },
          body: { outcome, note: note.trim() },
        }),
      ),
    onSuccess: async (_, outcome) => {
      toast.success(outcome === "actioned" ? "Marked as acted on" : "Closed with no action");
      props.onDecided();
      await refreshAll();
    },
  });
  const problem = action.error instanceof ApiProblem ? action.error : null;
  return (
    <SheetFooter className="border-t">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="report-note">What you did, and why</Label>
        <Textarea
          id="report-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Called the owner and warned them; suspended the salon"
          maxLength={500}
          rows={2}
        />
      </div>
      {action.error ? (
        <FormError message={errorMessage(action.error)} hint={problem?.hint} />
      ) : null}
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={action.isPending}
          onClick={() => action.mutate("actioned")}
        >
          {action.isPending ? "Working…" : "Acted on it"}
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={action.isPending}
          onClick={() => action.mutate("dismissed")}
        >
          No action needed
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        This only records the decision. Take a job ad down from Jobs, suspend the salon from its
        page, or ban someone from theirs. Whoever reported it isn't told.
      </p>
    </SheetFooter>
  );
}

function Review(props: { report: Report; position: string | null; onDecided: () => void }) {
  const { report } = props;
  const open = isOpen(report);
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>{subject(report)}</SheetTitle>
        <SheetDescription>
          {ABOUT[report.about]} · {REASONS[report.reason] ?? report.reason} · reported{" "}
          {formatDate(report.reported_at)}
          {props.position ? ` · ${props.position}` : null}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
        {report.reports > 1 ? (
          <Alert>
            <AlertDescription>
              {report.reports} reports on this{" "}
              {report.about === "job_seeker" ? "job seeker" : "salon"} in all.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">The report</h3>
          <DetailList
            flush
            items={[
              ["Reason", REASONS[report.reason] ?? report.reason],
              ["In their words", report.note || null],
              [
                report.about === "job_seeker" ? "Blocked them" : "Blocked the salon",
                report.blocked ? "Yes" : "No",
              ],
              ...(report.job_seeker
                ? ([
                    [
                      "Job seeker reported",
                      <Link
                        key="job-seeker"
                        to="/users/$userId"
                        params={{ userId: report.job_seeker.id }}
                        className="underline underline-offset-4"
                      >
                        {report.job_seeker.name || "Their account"}
                      </Link>,
                    ],
                  ] as [string, ReactNode][])
                : []),
              [
                "Reported by",
                <Link
                  key="reporter"
                  to="/users/$userId"
                  params={{ userId: report.reporter.id }}
                  className="underline underline-offset-4"
                >
                  {report.reporter.name || report.reporter.email || report.reporter.phone}
                </Link>,
              ],
              ...(report.outcome
                ? ([
                    ["Decision", OUTCOMES[report.outcome]],
                    ["Staff note", report.staff_note],
                    ["Decided", formatDate(report.decided_at)],
                  ] as [string, string | null][])
                : []),
            ]}
          />
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">
            {report.about === "job_seeker" ? "The salon that reported them" : "The salon"}
          </h3>
          <DetailList
            flush
            items={[
              [
                "Salon",
                <Link
                  key="salon"
                  to="/salons/$salonId"
                  params={{ salonId: report.salon.id }}
                  className="underline underline-offset-4"
                >
                  {report.salon.name}
                </Link>,
              ],
              ["Place", `${report.salon.suburb}, ${report.salon.state}`],
              ["Status", report.salon.status],
            ]}
          />
        </div>
        {report.copy ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">
              {report.about === "job_seeker" ? "Their profile" : ABOUT[report.about]} when reported
            </h3>
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">{report.copy.title}</p>
              <p className="mt-1 whitespace-pre-wrap">{report.copy.text || "No other words."}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Photos aren't copied: look at them on the page itself.
            </p>
          </div>
        ) : null}
        {report.about === "messages" || report.messages.length > 0 ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">
              The conversation when reported ({report.messages.length} messages)
            </h3>
            <ol className="flex flex-col gap-2">
              {report.messages.map((message) => (
                <li
                  key={`${message.created_at}-${message.from}`}
                  className={cn(
                    "rounded-md border p-3 text-sm",
                    message.from === "salon" ? "bg-muted" : "ml-6",
                  )}
                >
                  <div className="mb-1 text-xs text-muted-foreground">
                    {message.from === "salon"
                      ? `${message.sender_name || "Salon"} (salon)`
                      : "Job seeker"}{" "}
                    · {formatDate(message.created_at)}
                  </div>
                  <p className="whitespace-pre-wrap">{message.body}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
      {open ? <DecisionForm key={report.id} report={report} onDecided={props.onDecided} /> : null}
    </>
  );
}

export function ReportsPage() {
  const { show } = useSearch({ from: "/reports" });
  const navigate = useNavigate({ from: "/reports" });
  const status = show === "all" ? "all" : "open";
  const { cursor, reset, pager } = useCursors();
  const reports = useQuery(reportsQuery(status, cursor));
  const rows = reports.data?.data ?? [];
  const [reviewing, setReviewing] = useState<Report | null>(null);
  const current = reviewing ? (rows.find((row) => row.id === reviewing.id) ?? reviewing) : null;
  const waiting = rows.filter(isOpen);
  const index = current ? waiting.findIndex((row) => row.id === current.id) : -1;

  const next = () => {
    const after = waiting.filter((row) => row.id !== current?.id);
    setReviewing(after[Math.max(index, 0)] ?? after[0] ?? null);
  };

  return (
    <>
      <PageHeader
        title="Reports"
        description="What people report: a salon's messages, a job ad, a salon's page or a job seeker. Each keeps a copy of the words as they were."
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
      <FormError message={reports.isError ? errorMessage(reports.error) : null} />
      <Section>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reported</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Reported by</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Review</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((report) => (
                <TableRow
                  key={report.id}
                  className="cursor-pointer"
                  data-state={current?.id === report.id ? "selected" : undefined}
                  onClick={() => setReviewing(report)}
                >
                  <TableCell>
                    <div className="font-medium">{subject(report)}</div>
                    <div className="text-xs text-muted-foreground">
                      {ABOUT[report.about]}
                      {report.about === "job" ? ` · ${report.salon.name}` : null}
                      {report.about === "job_seeker" ? ` · by ${report.salon.name}` : null}
                      {report.reports > 1 ? ` · ${report.reports} reports` : null}
                    </div>
                  </TableCell>
                  <TableCell>{REASONS[report.reason] ?? report.reason}</TableCell>
                  <TableCell>
                    {report.reporter.name || report.reporter.email || report.reporter.phone}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(report.reported_at)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={isOpen(report) ? "outline" : "secondary"}>
                      {report.outcome ? OUTCOMES[report.outcome] : "Open"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant={isOpen(report) ? "default" : "outline"}
                      onClick={(event) => {
                        event.stopPropagation();
                        setReviewing(report);
                      }}
                    >
                      {isOpen(report) ? "Review" : "View"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        {reports.isSuccess && rows.length === 0 ? (
          <EmptyList>{status === "open" ? "No open reports." : "No reports yet."}</EmptyList>
        ) : null}
      </Section>
      {pager(reports.data?.next_cursor)}
      <Sheet open={current !== null} onOpenChange={(open) => (open ? null : setReviewing(null))}>
        <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
          {current ? (
            <Review
              report={current}
              position={index >= 0 ? `${index + 1} of ${waiting.length} open here` : null}
              onDecided={next}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
