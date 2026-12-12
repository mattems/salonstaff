/**
 * Two kinds of account share one `users` table (D-61): a job seeker's and a salon's may have the
 * same email or mobile, unique per kind. Better Auth knows nothing of kinds, so this wraps its
 * database adapter for one kind: any user it looks up by email or mobile is of that kind, and any
 * user it makes is given it. Lookups by ID (a session's person) are left alone.
 *
 * With no kind (reading a session, signing out), looking a user up by email or mobile, or making
 * one, is refused: every way in names the kind it signs in to.
 */
import type { AccountKind } from "@salonstaff/shared";
import type { drizzleAdapter } from "better-auth/adapters/drizzle";

type Adapter = ReturnType<ReturnType<typeof drizzleAdapter>>;
/** What Better Auth hands a transaction's work: the adapter without `transaction`. */
type TransactionAdapter = Omit<Adapter, "transaction">;
type Where = Parameters<Adapter["findOne"]>[0]["where"][number];

/** The fields that find a person by what they sign in with. */
const SIGN_IN_FIELDS = new Set(["email", "phoneNumber"]);

function scopedWhere(model: string, where: Where[] | undefined, kind: AccountKind | undefined) {
  if (model !== "user" || !where?.some((w) => SIGN_IN_FIELDS.has(w.field))) return where;
  if (!kind) throw new Error("Looking someone up by email or mobile needs an account kind (D-61)");
  // Every condition Better Auth uses on these fields is joined by AND; so is this one.
  return [...where, { field: "kind", value: kind, connector: "AND" as const }];
}

function scopedCalls(
  adapter: TransactionAdapter,
  kind: AccountKind | undefined,
): TransactionAdapter {
  return {
    ...adapter,
    create: (data) => {
      if (data.model !== "user") return adapter.create(data);
      if (!kind) throw new Error("Making an account needs an account kind (D-61)");
      return adapter.create({ ...data, data: { ...data.data, kind } });
    },
    findOne: (data) =>
      adapter.findOne({ ...data, where: scopedWhere(data.model, data.where, kind) ?? [] }),
    findMany: (data) =>
      adapter.findMany({ ...data, where: scopedWhere(data.model, data.where, kind) }),
    count: (data) => adapter.count({ ...data, where: scopedWhere(data.model, data.where, kind) }),
    update: (data) =>
      adapter.update({ ...data, where: scopedWhere(data.model, data.where, kind) ?? [] }),
    updateMany: (data) =>
      adapter.updateMany({ ...data, where: scopedWhere(data.model, data.where, kind) ?? [] }),
    delete: (data) =>
      adapter.delete({ ...data, where: scopedWhere(data.model, data.where, kind) ?? [] }),
    deleteMany: (data) =>
      adapter.deleteMany({ ...data, where: scopedWhere(data.model, data.where, kind) ?? [] }),
  };
}

function scoped(adapter: Adapter, kind: AccountKind | undefined): Adapter {
  return {
    ...scopedCalls(adapter, kind),
    // Inside a transaction Better Auth uses the adapter it's handed, so that one is scoped too.
    transaction: (callback) => adapter.transaction((trx) => callback(scopedCalls(trx, kind))),
  };
}

/** `factory` (Better Auth's `database` option) with every adapter it makes scoped to `kind`. */
export function scopedToKind(
  factory: ReturnType<typeof drizzleAdapter>,
  kind: AccountKind | undefined,
): ReturnType<typeof drizzleAdapter> {
  return (options) => scoped(factory(options), kind);
}
