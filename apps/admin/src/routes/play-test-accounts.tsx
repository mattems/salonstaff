import { confirmationTargets } from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ActionDialog } from "@/components/action-dialog";
import { CopyButton } from "@/components/copy-button";
import { EmptyList, FormError, PageHeader, Section } from "@/components/page";
import { api, errorMessage, unwrap } from "@/lib/api";
import { confirmWithPasskey } from "@/lib/confirm";
import { formatDate, formatDateTime } from "@/lib/format";
import { can, meQuery, type PlayTestAccount, playTestAccountsQuery } from "@/lib/queries";

/** The accounts Google Play's pre-launch report leaves behind (D-59), to check and delete. */
export function PlayTestAccountsPage() {
  const me = useQuery(meQuery).data;
  const accounts = useQuery(playTestAccountsQuery);
  const rows = accounts.data ?? [];
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  // Only what's still on the list counts: one deleted elsewhere drops out. The dialog lists
  // exactly these, and the passkey confirms exactly their IDs.
  const chosen = rows.filter((row) => picked.has(row.id));
  const selected = chosen.map((row) => row.id);
  const all = rows.length > 0 && selected.length === rows.length;
  const canDelete = can(me, "users:delete");
  const toggle = (id: string, on: boolean) =>
    setPicked((before) => {
      const next = new Set(before);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const count = (n: number) => `${n} account${n === 1 ? "" : "s"}`;

  return (
    <>
      <PageHeader
        title="Play test accounts"
        description="Made by Google Play's pre-launch report when it tests an Android upload: Google sign-in with a Gmail address, Not set up, and only ever from Google's own networks (D-59)."
      >
        {canDelete ? (
          <ActionDialog
            label={selected.length ? `Delete ${count(selected.length)}` : "Delete"}
            destructive
            disabled={selected.length === 0}
            title={`Delete ${count(selected.length)} permanently`}
            description="These accounts are deleted as deleting a person is, and recorded in the audit log one by one. Every one is checked again first: if any no longer looks like the robot's, nothing is deleted. This can't be undone. Asks for your passkey."
            reason={{
              label: "Reason",
              placeholder: "e.g. Google Play pre-launch report accounts",
              required: true,
              hint: "Recorded in the audit log against each account.",
            }}
            run={async (reason) => {
              const confirmation = await confirmWithPasskey(
                "user.delete_play_test",
                await confirmationTargets.playTestAccounts(selected),
              );
              return unwrap(
                await api.DELETE("/admin/v1/play-test-accounts", {
                  body: { ids: selected, reason, confirmation },
                }),
              );
            }}
            done={`${count(selected.length)} deleted`}
            onDone={() => setPicked(new Set())}
          >
            <ul className="flex flex-col divide-y rounded-md border text-sm">
              {chosen.map((row) => (
                <li key={row.id} className="flex flex-col gap-0.5 px-3 py-2">
                  <span className="font-medium break-all">{row.email ?? row.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {row.name} · joined {formatDate(row.created_at)} · Not set up
                    {row.profile
                      ? ` (profile started: ${row.profile.place || row.profile.name})`
                      : ""}
                  </span>
                  <LastSignIn row={row} />
                </li>
              ))}
            </ul>
          </ActionDialog>
        ) : null}
      </PageHeader>
      <FormError message={accounts.isError ? errorMessage(accounts.error) : null} />
      <Section>
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                {canDelete ? (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select all"
                      checked={all ? true : selected.length ? "indeterminate" : false}
                      disabled={rows.length === 0}
                      onCheckedChange={(on) =>
                        setPicked(new Set(on === true ? rows.map((row) => row.id) : []))
                      }
                    />
                  </TableHead>
                ) : null}
                <TableHead>Account</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Profile</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead>Addresses</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} data-state={picked.has(row.id) ? "selected" : undefined}>
                  {canDelete ? (
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${row.email ?? row.name}`}
                        checked={picked.has(row.id)}
                        onCheckedChange={(on) => toggle(row.id, on === true)}
                      />
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <Link to="/users/$userId" params={{ userId: row.id }} className="font-medium">
                      {row.name || row.email || "No name"}
                    </Link>
                    {row.email ? (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        {row.email}
                        <CopyButton value={row.email} label="Copy email address" />
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(row.created_at)}</TableCell>
                  <TableCell>
                    Not set up
                    {row.profile ? (
                      <div className="text-xs text-muted-foreground">
                        Profile started: {row.profile.name}
                        {row.profile.place ? `, ${row.profile.place}` : ""}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <LastSignIn row={row} />
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.addresses.map((ip) => (
                      <div key={ip}>{ip}</div>
                    ))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
        {accounts.isSuccess && rows.length === 0 ? (
          <EmptyList>No accounts from Google Play's test robot.</EmptyList>
        ) : null}
      </Section>
    </>
  );
}

/** When and where an account last signed in: its address, device and user agent. */
function LastSignIn({ row }: { row: PlayTestAccount }) {
  const last = row.last_sign_in;
  if (!last) return <span className="text-xs text-muted-foreground">No sign-in on record</span>;
  return (
    <div className="text-xs text-muted-foreground">
      <div className="whitespace-nowrap text-foreground">
        Last signed in {formatDateTime(last.at)}
      </div>
      <div>{[last.ip ?? "No address", last.device].filter(Boolean).join(" · ")}</div>
      {last.user_agent ? <div className="font-mono break-all">{last.user_agent}</div> : null}
    </div>
  );
}
