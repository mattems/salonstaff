/**
 * Applicants (D-17): who's waiting on you, where everyone is in the funnel, and moving them along.
 * Used by the Applicants page (every job at every salon you're on, D-20) and each job's page.
 *
 * A stage menu down the left (it stays put as the list scrolls), a search and filter chips like
 * kaybee's lists, and the applicants as rows; clicking one opens it beside the list. The board
 * shows the same applicants as a column per stage, dragged between them.
 */
import {
  APPLICANT_SORTS,
  type ApplicantSort,
  NOTIFIED_APPLICATION_STATUSES,
  SALON_APPLICATION_STATUSES,
} from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import { Input } from "@salonstaff/ui/components/input";
import { Kbd } from "@salonstaff/ui/components/kbd";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { ToggleGroup, ToggleGroupItem } from "@salonstaff/ui/components/toggle-group";
import { cn } from "@salonstaff/ui/lib/utils";
import { Link, useRouter } from "@tanstack/react-router";
import { Kanban, List, MoreHorizontal, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  type Applicant,
  Checks,
  MoveDialog,
  NEXT_STEP_LABEL,
  nameOf,
  needsLabel,
  nextStepOf,
  type PendingMove,
  StageBadge,
  type Status,
  stageLabel,
} from "@/components/applicant-bits";
import { ApplicantBoard } from "@/components/applicant-board";
import { ApplicantPanel } from "@/components/applicant-panel";
import { FilterBar, type FilterDefinition } from "@/components/filter-bar";
import { selectClass } from "@/components/form";
import { EmptyState } from "@/components/page";
import { PersonAvatar } from "@/components/person-avatar";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { ago } from "@/lib/format";

type Check = "identity" | "right_to_work" | "qualification";

/** The stage menu's choices: a status, everyone, or (when none is chosen) those needing action. */
type Stage = Status | "all";

/** The filters, as they sit in the page's address. Lists are comma-separated. */
export interface ApplicantSearch {
  /** Some of your salons, on the page across all of them. */
  salon?: string | undefined;
  /** Left out: those who need action. */
  status?: Stage | undefined;
  job?: string | undefined;
  unread?: boolean | undefined;
  verified?: string | undefined;
  openToWork?: boolean | undefined;
  minYears?: number | undefined;
  /** Applied in the last this many days. */
  applied?: number | undefined;
  q?: string | undefined;
  sort?: ApplicantSort | undefined;
  /** The board instead of the list. */
  view?: "board" | undefined;
  /** The application open beside the list. */
  open?: string | undefined;
}

const STAGE_VALUES = new Set<string>(["all", ...SALON_APPLICATION_STATUSES.map((s) => s.value)]);
const SORT_VALUES = new Set<string>(APPLICANT_SORTS.map((s) => s.value));
const CHECKS: { value: Check; label: string }[] = [
  { value: "identity", label: "ID verified" },
  { value: "right_to_work", label: "Work rights checked" },
  { value: "qualification", label: "Qualification verified" },
];
const YEARS = [1, 2, 3, 5, 10];
const APPLIED_DAYS = [7, 30];

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;
const listOf = (value: string | undefined) => (value ?? "").split(",").filter(Boolean);
const joined = (values: string[]) => (values.length ? values.join(",") : undefined);
const whole = (value: unknown, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= max ? n : undefined;
};

export function validateApplicantSearch(search: Record<string, unknown>): ApplicantSearch {
  return {
    salon: text(search.salon),
    status: STAGE_VALUES.has(String(search.status)) ? (search.status as Stage) : undefined,
    job: text(search.job),
    unread: search.unread === true || search.unread === "true" ? true : undefined,
    verified: text(search.verified),
    openToWork: search.openToWork === true || search.openToWork === "true" ? true : undefined,
    minYears: whole(search.minYears, 60),
    applied: whole(search.applied, 365),
    q: text(search.q),
    sort: SORT_VALUES.has(String(search.sort)) ? (search.sort as ApplicantSort) : undefined,
    view: search.view === "board" ? "board" : undefined,
    open: text(search.open),
  };
}

/** What the list loads from: everything but which applicant is open beside it. */
export const applicantDeps = ({ open: _, ...search }: ApplicantSearch) => search;

/**
 * Loads the applicants the filters match: one job's (on its page), or every job's at all your
 * salons (or those in `search.salon`). The board loads every stage.
 */
export async function loadApplicants(
  search: ApplicantSearch,
  job?: { salonId: string; jobId: string },
) {
  const board = search.view === "board";
  const query = {
    jobId: job?.jobId ?? search.job,
    status: board || !search.status || search.status === "all" ? undefined : search.status,
    needsAction: !board && !search.status ? ("true" as const) : undefined,
    unread: search.unread ? ("true" as const) : undefined,
    verified: search.verified,
    openToWork: search.openToWork ? ("true" as const) : undefined,
    minYears: search.minYears,
    appliedWithin: search.applied,
    q: search.q,
    sort: search.sort ?? "newest",
  };
  return job
    ? unwrap(
        await api.GET("/v1/employer/salons/{salonId}/applicants", {
          params: { path: { salonId: job.salonId }, query },
        }),
      )
    : unwrap(
        await api.GET("/v1/employer/applicants", {
          params: { query: { ...query, salonId: search.salon } },
        }),
      );
}

export function ApplicantsBrowser({
  data,
  search,
  onSearch,
  jobs,
  salons,
  emptyMessage,
}: {
  data: Schemas["SalonApplicants"];
  search: ApplicantSearch;
  onSearch: (next: ApplicantSearch) => void;
  /** To filter by job, on the page for every job. */
  jobs?: { id: string; title: string; salonId: string }[];
  /** To filter by salon, on the page across all of them. */
  salons?: { id: string; name: string }[];
  emptyMessage: string;
}) {
  const features = useFeatures();
  const several = (salons?.length ?? 0) > 1;
  const chosenSalons = listOf(search.salon);
  const showSalon = several && chosenSalons.length !== 1;
  const board = search.view === "board";
  const set = (patch: Partial<ApplicantSearch>) => onSearch({ ...search, ...patch });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [q, setQ] = useState(search.q ?? "");

  // Searching as they type, a moment after they stop.
  useEffect(() => {
    const typed = q.trim() || undefined;
    if (typed === search.q) return;
    const timer = setTimeout(() => onSearch({ ...search, q: typed }), 300);
    return () => clearTimeout(timer);
  }, [q, search, onSearch]);

  // A ticked applicant who's left the list is no longer ticked.
  const items = data.items;
  const chosen = items.filter((a) => selected.has(a.id));
  useEffect(() => {
    setSelected((current) => {
      const ids = new Set(items.map((a) => a.id));
      const kept = new Set([...current].filter((id) => ids.has(id)));
      return kept.size === current.size ? current : kept;
    });
  }, [items]);

  const definitions: FilterDefinition[] = [
    ...(several && salons
      ? [
          {
            key: "salon",
            label: "Salon",
            options: salons.map((s) => ({ value: s.id, label: s.name })),
          },
        ]
      : []),
    ...(jobs
      ? [
          {
            key: "job",
            label: "Job",
            options: jobs
              .filter((job) => !chosenSalons.length || chosenSalons.includes(job.salonId))
              .map((job) => ({ value: job.id, label: job.title })),
            empty: "No jobs yet",
          },
        ]
      : []),
    {
      key: "verified",
      label: "Verified",
      options: CHECKS.filter((c) => c.value !== "identity" || features.idCheck).map((c) => ({
        value: c.value,
        label: c.label,
      })),
    },
    {
      key: "experience",
      label: "Experience",
      options: YEARS.map((y) => ({ value: String(y), label: `${y}+ years` })),
    },
    {
      key: "applied",
      label: "Applied",
      options: APPLIED_DAYS.map((d) => ({ value: String(d), label: `In the last ${d} days` })),
    },
    {
      key: "only",
      label: "Only",
      options: [
        { value: "unread", label: "Unread replies" },
        { value: "openToWork", label: "Open to work" },
      ],
    },
  ];

  const values: Record<string, string[]> = {
    salon: chosenSalons,
    job: listOf(search.job),
    verified: listOf(search.verified),
    experience: search.minYears ? [String(search.minYears)] : [],
    applied: search.applied ? [String(search.applied)] : [],
    only: [...(search.unread ? ["unread"] : []), ...(search.openToWork ? ["openToWork"] : [])],
  };

  function setFilter(key: string, chosenValues: string[]) {
    const numbers = chosenValues.map(Number);
    switch (key) {
      case "salon": {
        // Jobs at salons no longer chosen go too.
        const salonIds = new Set(chosenValues);
        const keptJobs = listOf(search.job).filter((id) => {
          const job = jobs?.find((j) => j.id === id);
          return !chosenValues.length || (job && salonIds.has(job.salonId));
        });
        return set({ salon: joined(chosenValues), job: joined(keptJobs) });
      }
      case "job":
        return set({ job: joined(chosenValues) });
      case "verified":
        return set({ verified: joined(chosenValues) });
      // Any of several ticked matches: the fewest years, the most days.
      case "experience":
        return set({ minYears: numbers.length ? Math.min(...numbers) : undefined });
      case "applied":
        return set({ applied: numbers.length ? Math.max(...numbers) : undefined });
      case "only":
        return set({
          unread: chosenValues.includes("unread") || undefined,
          openToWork: chosenValues.includes("openToWork") || undefined,
        });
    }
  }

  const filtered = Object.values(values).some((v) => v.length > 0) || !!search.q;
  const stage: Stage | "action" = search.status ?? "action";
  const open = (id: string | undefined) => onSearch({ ...search, open: id });

  return (
    <div
      className={cn(
        "space-y-4",
        !board && "md:grid md:grid-cols-[11rem_minmax(0,1fr)] md:items-start md:gap-6 md:space-y-0",
      )}
    >
      {!board && (
        <StageMenu
          data={data}
          stage={stage}
          onStage={(next) => {
            setSelected(new Set());
            set({ status: next === "action" ? undefined : next });
          }}
        />
      )}

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative w-56">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
            <Input
              aria-label="Search by name"
              placeholder="Search by name"
              className="h-7 rounded-md pl-7 text-xs md:text-xs"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
          <FilterBar definitions={definitions} values={values} onChange={setFilter} />
          <div className="ml-auto flex items-center gap-2">
            <span className="text-muted-foreground text-xs">
              {items.length} {items.length === 1 ? "applicant" : "applicants"}
            </span>
            <select
              className={cn(selectClass, "h-7 w-auto py-0 text-xs md:text-xs")}
              value={search.sort ?? "newest"}
              onChange={(e) => set({ sort: e.target.value as ApplicantSort })}
              aria-label="Sort"
            >
              {APPLICANT_SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={board ? "board" : "list"}
              onValueChange={(value) => {
                if (!value) return;
                setSelected(new Set());
                set({ view: value === "board" ? "board" : undefined });
              }}
              aria-label="View"
            >
              <ToggleGroupItem value="list" aria-label="List" title="List" className="h-7">
                <List />
              </ToggleGroupItem>
              <ToggleGroupItem value="board" aria-label="Board" title="Board" className="h-7">
                <Kanban />
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        {chosen.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <span className="font-medium">{chosen.length} selected</span>
            <MoveMenu label="Move to…" onMove={(to) => setPending({ applicants: chosen, to })} />
            <Button
              size="sm"
              variant="outline"
              className="text-destructive"
              onClick={() => setPending({ applicants: chosen, to: "declined" })}
            >
              Not progressing…
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
          </div>
        )}

        {items.length === 0 ? (
          <EmptyState
            title={
              stage === "action" && !filtered
                ? "Nobody is waiting on you"
                : filtered || stage !== "all"
                  ? "Nobody matches"
                  : "No applicants yet"
            }
            description={
              stage === "action" && !filtered
                ? data.total
                  ? "Everyone has been decided on and all replies are read. See them all under All."
                  : emptyMessage
                : filtered
                  ? "Try fewer filters."
                  : stage === "all"
                    ? emptyMessage
                    : "Nobody is at this stage."
            }
          />
        ) : board ? (
          <ApplicantBoard items={items} showJob={!!jobs} onOpen={open} onMove={setPending} />
        ) : (
          <ApplicantTable
            items={items}
            showJob={!!jobs}
            showSalon={showSalon}
            selected={selected}
            onSelect={setSelected}
            onOpen={open}
            onMove={setPending}
          />
        )}
        {data.truncated && (
          <p className="text-muted-foreground text-sm">
            Showing the first {items.length}. Narrow the filters to see the rest.
          </p>
        )}
        {!board && items.length > 0 && (
          <p className="hidden text-muted-foreground text-xs md:block">
            Click someone to open them. <Kbd>J</Kbd> and <Kbd>K</Kbd> step through the list,{" "}
            <Kbd>S</Kbd> moves them on, <Kbd>X</Kbd> marks them not progressing.
          </p>
        )}
      </div>

      <ApplicantPanel openId={search.open} items={items} onOpen={open} showSalon={showSalon} />
      <MoveDialog
        pending={pending}
        onClose={(moved) => {
          if (moved) setSelected(new Set());
          setPending(null);
        }}
      />
    </div>
  );
}

/** Needs action, everyone, and each stage, with how many: it stays put as the list scrolls. */
function StageMenu({
  data,
  stage,
  onStage,
}: {
  data: Schemas["SalonApplicants"];
  stage: Stage | "action";
  onStage: (stage: Stage | "action") => void;
}) {
  const item = (value: Stage | "action", label: string, count: number, strong = false) => {
    const on = stage === value;
    return (
      <Button
        key={value}
        size="sm"
        variant={on ? "secondary" : "ghost"}
        aria-pressed={on}
        onClick={() => onStage(value)}
        className="md:w-full md:justify-between"
      >
        {label}
        <span
          className={cn(
            "text-muted-foreground tabular-nums",
            strong &&
              count > 0 &&
              "rounded-full bg-primary px-1.5 font-semibold text-primary-foreground text-xs",
          )}
        >
          {count}
        </span>
      </Button>
    );
  };
  return (
    <nav aria-label="Stage" className="flex flex-wrap gap-1 md:sticky md:top-4 md:flex-col">
      {item("action", "Needs action", data.needsAction, true)}
      <hr className="hidden md:my-1 md:block" />
      {item("all", "All", data.total)}
      {SALON_APPLICATION_STATUSES.map((s) =>
        item(s.value, stageLabel(s.value), data.counts[s.value] ?? 0),
      )}
    </nav>
  );
}

function MoveMenu({ label, onMove }: { label: string; onMove: (to: Status) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline">
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {SALON_APPLICATION_STATUSES.filter((s) => s.value !== "declined").map((s) => (
          <DropdownMenuItem key={s.value} onSelect={() => onMove(s.value)}>
            {stageLabel(s.value)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The applicants as rows: tick some to move them together, click one to open it. */
function ApplicantTable({
  items,
  showJob,
  showSalon,
  selected,
  onSelect,
  onOpen,
  onMove,
}: {
  items: Applicant[];
  showJob: boolean;
  showSalon: boolean;
  selected: Set<string>;
  onSelect: (ids: Set<string>) => void;
  onOpen: (id: string) => void;
  onMove: (move: PendingMove) => void;
}) {
  const all = items.length > 0 && items.every((a) => selected.has(a.id));
  const some = items.some((a) => selected.has(a.id));
  const tick = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    onSelect(next);
  };
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-0">
              <Checkbox
                aria-label="Select everyone shown"
                checked={all ? true : some ? "indeterminate" : false}
                onCheckedChange={(on) =>
                  onSelect(on === true ? new Set(items.map((a) => a.id)) : new Set())
                }
              />
            </TableHead>
            <TableHead>Applicant</TableHead>
            {showJob && <TableHead className="hidden lg:table-cell">Job</TableHead>}
            <TableHead className="hidden md:table-cell">Exp</TableHead>
            <TableHead className="hidden xl:table-cell">Checks</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead className="hidden md:table-cell">Applied</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((applicant) => {
            const person = applicant.candidate;
            const step = nextStepOf(applicant);
            const needs = needsLabel(applicant);
            const declined = applicant.status === "declined";
            return (
              <TableRow
                key={applicant.id}
                data-state={selected.has(applicant.id) ? "selected" : undefined}
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest("button, a, input, [role=checkbox]"))
                    return;
                  onOpen(applicant.id);
                }}
                className="cursor-pointer"
              >
                <TableCell>
                  <Checkbox
                    aria-label={`Select ${nameOf(applicant)}`}
                    checked={selected.has(applicant.id)}
                    onCheckedChange={(on) => tick(applicant.id, on === true)}
                  />
                </TableCell>
                <TableCell className={cn("max-w-72", declined && "opacity-60")}>
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <PersonAvatar name={nameOf(applicant)} photoUrl={person?.photoUrl} />
                      {needs && (
                        <span
                          className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-primary"
                          aria-hidden
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        className="block truncate font-medium hover:underline"
                        onClick={() => onOpen(applicant.id)}
                      >
                        {nameOf(applicant)}
                      </button>
                      {person && (
                        <p className="truncate text-muted-foreground text-xs">
                          {person.headline ? `${person.headline} · ` : ""}
                          {person.suburb} {person.state}
                        </p>
                      )}
                    </div>
                  </div>
                </TableCell>
                {showJob && (
                  <TableCell
                    className={cn("hidden max-w-48 lg:table-cell", declined && "opacity-60")}
                  >
                    <p className="truncate">{applicant.job.title}</p>
                    {showSalon && (
                      <p className="truncate text-muted-foreground text-xs">
                        {applicant.salon.name}
                      </p>
                    )}
                  </TableCell>
                )}
                <TableCell className="hidden whitespace-nowrap tabular-nums md:table-cell">
                  {person ? `${person.yearsExperience} yrs` : ""}
                </TableCell>
                <TableCell className="hidden xl:table-cell">
                  <Checks applicant={applicant} />
                </TableCell>
                <TableCell>
                  <StageBadge status={applicant.status} />
                  {needs && <p className="mt-0.5 font-medium text-primary text-xs">{needs}</p>}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                  {ago(applicant.createdAt)}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {step && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="hidden sm:inline-flex"
                        onClick={() => onMove({ applicants: [applicant], to: step })}
                      >
                        {NEXT_STEP_LABEL[step]}
                      </Button>
                    )}
                    <RowMenu applicant={applicant} onOpen={onOpen} onMove={onMove} />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function RowMenu({
  applicant,
  onOpen,
  onMove,
}: {
  applicant: Applicant;
  onOpen: (id: string) => void;
  onMove: (move: PendingMove) => void;
}) {
  const salonId = applicant.salon.id;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8" aria-label="More">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onOpen(applicant.id)}>Open</DropdownMenuItem>
        {applicant.candidate && (
          <>
            <DropdownMenuItem asChild>
              <Link
                to="/employer/messages"
                search={{ salon: salonId, with: applicant.candidateId }}
              >
                {applicant.lastMessageAt ? "Messages" : "Message"}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link
                to="/employer/$salonId/candidates/$id"
                params={{ salonId, id: applicant.candidateId }}
              >
                Full profile
              </Link>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-muted-foreground text-xs">Move to</DropdownMenuLabel>
        {SALON_APPLICATION_STATUSES.filter((s) => s.value !== applicant.status).map((s) => (
          <DropdownMenuItem
            key={s.value}
            className={cn(s.value === "declined" && "text-destructive")}
            onSelect={() => onMove({ applicants: [applicant], to: s.value })}
          >
            {stageLabel(s.value)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Where an application is up to, changed in place. For the statuses they're told about, "Tell them"
 * (on by default) says whether they get a notice.
 */
export function StatusSelect({
  salonId,
  applicationId,
  status: initial,
  bare = false,
}: {
  salonId: string;
  applicationId: string;
  /** As the API sends it; salons are never sent withdrawn applications (D-27). */
  status: Schemas["Applicant"]["status"];
  /** Without the "Status" label, beside the job's title. */
  bare?: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initial as Status);
  const [tell, setTell] = useState(true);
  const [pending, setPending] = useState(false);
  async function change(next: Status) {
    const before = status;
    setStatus(next);
    setPending(true);
    try {
      unwrap(
        await api.PATCH("/v1/employer/salons/{salonId}/applications/{id}", {
          params: { path: { salonId, id: applicationId } },
          body: { status: next, notify: tell },
        }),
      );
      toast.success(
        tell && NOTIFIED_APPLICATION_STATUSES.includes(next)
          ? "Status updated: they've been told"
          : "Status updated",
      );
      void router.invalidate();
    } catch (error) {
      setStatus(before);
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2">
        <span className={bare ? "sr-only" : "text-muted-foreground"}>Status</span>
        <select
          className={cn(selectClass, "w-auto")}
          value={status}
          disabled={pending}
          onChange={(event) => change(event.target.value as Status)}
        >
          {SALON_APPLICATION_STATUSES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label
        className="flex items-center gap-2 text-muted-foreground"
        title="Shortlisted, interview, hired and not progressing send them a notice"
      >
        <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />
        Tell them
      </label>
    </div>
  );
}
