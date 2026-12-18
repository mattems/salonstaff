import { VERIFICATION_SCORE_PARTS } from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import { Input } from "@salonstaff/ui/components/input";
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
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { EmptyList, FormError, PageHeader, Section, useCursors } from "@/components/page";
import { checkStatusLabel, StatusBadge } from "@/components/person-review";
import { partsOf, ScoreBar } from "@/components/verification-score";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { type UserFilters, usersQuery } from "@/lib/queries";

const ALL = "all";

/** The score's bands for the filter: what each asks the API for. */
const SCORE_BANDS = {
  full: { label: "100: fully verified", min: 100, max: undefined },
  high: { label: "75 to 99", min: 75, max: 99 },
  mid: { label: "50 to 74", min: 50, max: 74 },
  low: { label: "Under 50", min: undefined, max: 49 },
} as const;
type ScoreBand = keyof typeof SCORE_BANDS;

type JobSeekerFilters = Pick<UserFilters, "q" | "banned" | "flagged"> & {
  score?: ScoreBand | undefined;
};

export function validateJobSeekersSearch(search: Record<string, unknown>): JobSeekerFilters {
  return {
    ...(typeof search.q === "string" && search.q ? { q: search.q } : {}),
    ...(search.banned === "true" ? { banned: "true" as const } : {}),
    ...(search.flagged === "true" ? { flagged: "true" as const } : {}),
    ...(typeof search.score === "string" && search.score in SCORE_BANDS
      ? { score: search.score as ScoreBand }
      : {}),
  };
}

const CHECKS = [
  ["right_to_work", "Right to work"],
  ["qualification", "Qualification"],
  ["identity", "ID"],
] as const;

/** Job seekers only, with how verified each one is (D-41): People has everyone. */
export function JobSeekersPage() {
  const filters = useSearch({ from: "/job-seekers" });
  const navigate = useNavigate({ from: "/job-seekers" });
  const [draft, setDraft] = useState(filters.q ?? "");
  const { cursor, reset, pager } = useCursors();
  const { score: band, ...rest } = filters;
  const users = useQuery(
    usersQuery(
      {
        ...rest,
        kind: "seeker",
        score_min: band ? SCORE_BANDS[band].min : undefined,
        score_max: band ? SCORE_BANDS[band].max : undefined,
      },
      cursor,
    ),
  );
  const rows = users.data?.data ?? [];
  const set = (patch: Partial<JobSeekerFilters>) => {
    reset();
    navigate({ search: validateJobSeekersSearch({ ...filters, ...patch }) });
  };
  const search = (event: FormEvent) => {
    event.preventDefault();
    set({ q: draft.trim() || undefined });
  };
  const state = filters.banned ? "banned" : filters.flagged ? "flagged" : ALL;

  return (
    <>
      <PageHeader
        title="Job seekers"
        description={`Newest first. Their verification score is out of 100: ${VERIFICATION_SCORE_PARTS}.`}
      />
      <form onSubmit={search} className="flex flex-wrap gap-2">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Email, name, mobile or verification ID (SSV-…)"
          aria-label="Search job seekers"
          className="min-w-52 flex-1"
        />
        <Button type="submit" variant="outline">
          <Search />
          Search
        </Button>
        <Select
          value={state}
          onValueChange={(value) =>
            set({
              banned: value === "banned" ? "true" : undefined,
              flagged: value === "flagged" ? "true" : undefined,
            })
          }
        >
          <SelectTrigger className="w-40" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any status</SelectItem>
            <SelectItem value="banned">Banned</SelectItem>
            <SelectItem value="flagged">Flagged</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={band ?? ALL}
          onValueChange={(value) =>
            set({ score: value === ALL ? undefined : (value as ScoreBand) })
          }
        >
          <SelectTrigger className="w-44" aria-label="Verification score">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any score</SelectItem>
            {(Object.keys(SCORE_BANDS) as ScoreBand[]).map((key) => (
              <SelectItem key={key} value={key}>
                {SCORE_BANDS[key].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </form>
      <FormError message={users.isError ? errorMessage(users.error) : null} />
      <Section>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job seeker</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Score (of 100)</TableHead>
                {CHECKS.map(([kind, label]) => (
                  <TableHead key={kind}>{label}</TableHead>
                ))}
                <TableHead>Joined</TableHead>
                <TableHead>Tags</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((user) => {
                const v = user.verification;
                return (
                  <TableRow key={user.id}>
                    <TableCell>
                      <Link
                        to="/users/$userId"
                        params={{ userId: user.id }}
                        className="font-medium"
                      >
                        {user.name || user.email || "No name yet"}
                      </Link>
                      {user.email ? (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          {user.email}
                          <CopyButton value={user.email} label="Copy email address" />
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{user.phone ?? "–"}</TableCell>
                    <TableCell
                      className="whitespace-nowrap"
                      title={
                        v
                          ? partsOf(v)
                              .map((p) => `${p.label} ${p.points}: ${p.passed ? "yes" : "not yet"}`)
                              .join("\n")
                          : undefined
                      }
                    >
                      {v ? <ScoreBar score={v.score} /> : "–"}
                    </TableCell>
                    {CHECKS.map(([kind]) => (
                      <TableCell key={kind}>
                        {v ? (
                          <StatusBadge status={v[kind]} label={checkStatusLabel(kind, v[kind])} />
                        ) : (
                          "–"
                        )}
                      </TableCell>
                    ))}
                    <TableCell className="whitespace-nowrap">
                      {formatDate(user.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {user.banned_at ? <Badge variant="destructive">Banned</Badge> : null}
                        {user.app_review ? <Badge variant="outline">App Review</Badge> : null}
                        {user.open_flags > 0 ? (
                          <Badge variant="outline">Flagged ({user.open_flags})</Badge>
                        ) : null}
                        {v && !v.email ? <Badge variant="outline">No email</Badge> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardTable>
        {users.isSuccess && rows.length === 0 ? <EmptyList>Nobody matches.</EmptyList> : null}
      </Section>
      {pager(users.data?.next_cursor)}
    </>
  );
}
