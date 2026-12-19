/** Ready-made people, salons and jobs for the API tests. Every name, email and ABN is unique. */
import { decodeId, encodeId, isValidAbn } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { expect } from "vitest";
import { APP_ORIGIN, codeFor, type createTestApp, query } from "./helpers";

type App = ReturnType<typeof createTestApp>;
export type Person = Awaited<ReturnType<App["person"]>>;

/** Someone on a salon's team, with `at(path)` for that salon's employer routes. */
export type SalonPerson = Person & { salonId: string; at: (path?: string) => string };

/** The employer routes of one salon (D-11). */
export const salonRoute = (salonId: string, path = "") => `/v1/employer/salons/${salonId}${path}`;

/** Points a person's `at(path)` at one of their salons. */
export function asSalon(person: Person, salonId: string): SalonPerson {
  return Object.assign(person, { salonId, at: (path = "") => salonRoute(salonId, path) });
}
/** Anyone who can send requests as themselves. */
export interface Caller {
  api<T = Record<string, unknown>>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: T }>;
}

export const uid = () => crypto.randomUUID().slice(0, 8);

/** A random ABN that passes the checksum. */
export function randomAbn(): string {
  for (;;) {
    const rest = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join("");
    for (let prefix = 10; prefix <= 99; prefix++) {
      if (isValidAbn(`${prefix}${rest}`)) return `${prefix}${rest}`;
    }
  }
}

/** A suburb nobody else's test uses, so listings there are only ours. */
export const testSuburb = () => `Testvale ${uid()}`;

/** The smallest valid PNG: one transparent pixel. */
export const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  ),
  (ch) => ch.charCodeAt(0),
);
export const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

/** The table of a VEVO PDF made by `vevoPdf`: made-up details, laid out as the real one. */
export const VEVO_ROWS: [string, string][] = [
  ["Family name", "TAYLOR"],
  ["Given name(s)", "Alex Jordan"],
  ["Visa description", "PROVISIONAL RESIDENT"],
  ["Document number", "000000000"],
  ["Visa class / subclass", "UK / 820"],
  ["Visa grant date", "15 October 2024"],
  ["Visa status", "In Effect"],
  ["Period of stay", "Indefinite"],
];

/**
 * A VEVO PDF as Home Affairs makes it (D-08): Apache FOP, Helvetica, each page's text in a Flate
 * stream with every label and value moved into place by `cm`, values drawn before their labels.
 * Made-up details; `rows` replace `VEVO_ROWS`, `work` is the Work entitlements sentence, and
 * `checkedOn` the day it was checked in VEVO (today, by default).
 */
export async function vevoPdf(
  options: { rows?: [string, string][]; work?: string; checkedOn?: Date } = {},
): Promise<Uint8Array> {
  // As VEVO writes it: "Friday December 18, 2026 17:39:07 (AEDT)".
  const on = options.checkedOn ?? new Date();
  const [weekday, month] = [
    ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][on.getUTCDay()],
    [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ][on.getUTCMonth()],
  ];
  const day = `${weekday} ${month} ${on.getUTCDate()},`;
  const time = `${on.getUTCFullYear()} 17:39:07 (AEDT) Canberra, Australia (GMT +1100)`;
  const literal = (text: string) => text.replace(/[\\()]/g, (c) => `\\${c}`);
  const text = (x: number, y: number, value: string) =>
    `q\n1 0 0 1 ${x} ${y} cm\nBT\n/F1 9 Tf\n1 0 0 -1 0 0 Tm [(${literal(value)})] TJ\nET\nQ\n`;
  const rows = options.rows ?? VEVO_ROWS;
  const page1 = [
    text(90, 25, "Visa Entitlement Verification Online (VEVO)"),
    text(196, 47, "Visa Details Check"),
    text(
      66,
      90,
      `This document contains the result of a VEVO Visa Details Check and is valid as at ${day}`,
    ),
    text(66, 100, `${time}.`),
    text(280, 400, `Valid as at ${day} ${time}`),
    ...rows.flatMap(([label, value], i) => [
      text(286, 415 + i * 15.3, value),
      text(66, 415 + i * 15.3, label),
    ]),
  ].join("");
  const page2 = [
    text(66, 30, "Work entitlements"),
    text(66, 52, options.work ?? "The Visa Holder has unlimited Work Entitlements"),
    text(66, 69, "Workplace rights"),
  ].join("");
  const deflate = async (content: string) =>
    new Uint8Array(
      await new Response(
        new Blob([content]).stream().pipeThrough(new CompressionStream("deflate")),
      ).arrayBuffer(),
    );
  const encode = (s: string) => new TextEncoder().encode(s);
  const stream = (n: number, dictionary: string, bytes: Uint8Array) => [
    encode(`${n} 0 obj\n<< ${dictionary} >>\nstream\n`),
    bytes,
    encode("\nendstream\nendobj\n"),
  ];
  const parts = [
    encode("%PDF-1.4\n"),
    // The coat of arms: an image, no text.
    ...stream(
      1,
      "/Type /XObject /Subtype /Image /Filter /DCTDecode",
      new Uint8Array([255, 216, 66, 84, 255, 217]),
    ),
    ...stream(2, "/Length 3 0 R /Filter /FlateDecode", await deflate(page1)),
    ...stream(4, "/Length 5 0 R /Filter /FlateDecode", await deflate(page2)),
    encode("trailer\n<< >>\n%%EOF\n"),
  ];
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function form(
  fields: Record<string, string | { bytes: Uint8Array; name: string; type: string }>,
) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string") data.append(key, value);
    else data.append(key, new File([value.bytes], value.name, { type: value.type }));
  }
  return data;
}

export const profileInput = (overrides: Record<string, unknown> = {}) => ({
  firstName: "Sam",
  lastName: `Tester${uid()}`,
  headline: "Colourist who loves blondes",
  suburb: "Surry Hills",
  state: "NSW",
  postcode: "2010",
  roles: ["colourist"],
  yearsExperience: 6,
  rightToWork: "citizen",
  openToWork: true,
  ...overrides,
});

/** A job seeker with a saved profile. */
export async function seekerWithProfile(app: App, name = "Seeker") {
  const person = await app.person(name);
  const saved = await person.api("PUT", "/v1/me/profile", profileInput());
  expect(saved.status).toBe(200);
  return person;
}

/**
 * A job seeker with a profile and no mobile: what "Lost your number?" leaves (D-41) until they
 * verify one again. Job seekers sign up by mobile, so this takes it away after the profile is made.
 */
export async function legacySeeker(app: App, name = "Legacy") {
  const person = await seekerWithProfile(app, name);
  await query(
    sql`update users set phone_number = null, phone_number_verified = false where email = ${person.email.toLowerCase()}`,
  );
  return person;
}

/** Passes the person's identity check through the local mock. */
export async function verifyIdentity(person: Caller, outcome: "verified" | "failed" = "verified") {
  const started = await person.api<{ url: string }>("POST", "/v1/me/checks/identity", {});
  expect(started.status).toBe(200);
  const ref = new URL(started.body.url).searchParams.get("ref") as string;
  const done = await person.api("POST", `/v1/dev/identity/${ref}`, { outcome });
  expect(done.status).toBe(200);
  return ref;
}

/** An apply form's body: the work-rights tick box (D-08) is required. */
export const APPLY = { confirmsWorkRights: true } as const;

/** A random Australian mobile nobody else's test has. */
export const randomMobile = () =>
  `+6141${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
/** Where the local SMS stand-in sends a mobile's texts. */
export const smsTo = (phoneNumber: string) => `sms+${phoneNumber.slice(1)}@local.test`;

/** Gives the person a verified mobile through the audited change. */
export async function addMobile(app: App, person: Person, phoneNumber = randomMobile()) {
  const asked = await person.api("POST", "/v1/me/mobile", { phoneNumber });
  expect(asked.status).toBe(200);
  const code = codeFor(app.sent, smsTo(phoneNumber));
  const done = await person.api("POST", "/v1/me/mobile/confirm", { phoneNumber, code });
  expect(done.status).toBe(200);
  return phoneNumber;
}

/**
 * A job seeker who may apply: profile saved and a verified mobile (D-08). Their identity is
 * verified too, which applying doesn't need, so salons' views show a badge and a reference.
 */
export async function readySeeker(app: App, name = "Ready") {
  const person = await seekerWithProfile(app, name);
  await addMobile(app, person);
  await verifyIdentity(person);
  return person;
}

export interface MySalon {
  id: string;
  name: string;
  path: string;
  slug: string;
  freeUntil: string | null;
  listingCredits: number;
  role: "owner" | "manager";
  /** The business it belongs to (D-76). */
  business: { id: string; name: string } | null;
  /** Pays for its business's jobs: owners, and managers allowed to (D-76). */
  canPay: boolean;
  entitlement: { ok: boolean; via: string | null; reason: string | null };
  /** We've checked that its owners run it (D-62). */
  checked: boolean;
}

export const salonInput = (overrides: Record<string, unknown> = {}) => ({
  name: `Test Salon ${uid()}`,
  abn: randomAbn(),
  contactName: "Olive Owner",
  phone: "0290001234",
  suburb: testSuburb(),
  state: "NSW",
  postcode: "2010",
  about: "A friendly test salon.",
  ...overrides,
});

/**
 * Marks a salon's ABN verified, as the business register would with a matching name (S-03): only
 * then does it reach people who haven't applied to it. Tests have no register to ask.
 */
export async function verifyAbn(salonId: string) {
  await query(
    sql`update salons set abn_status = 'verified' where id = ${decodeId("salon", salonId)}`,
  );
}

/** An employer with their own salon. */
export async function salonOwner(app: App, overrides: Record<string, unknown> = {}) {
  const person = await app.person("Owner", { role: "employer" });
  const created = await person.api<MySalon>("POST", "/v1/employer/salons", salonInput(overrides));
  expect(created.status).toBe(201);
  return { owner: asSalon(person, created.body.id), salon: created.body };
}

/** The business a salon belongs to (D-76), its ID as stored. */
export async function businessOf(salonId: string): Promise<string> {
  const [row] = await query<{ business_id: string }>(
    sql`select business_id from salons where id = ${decodeId("salon", salonId)}`,
  );
  return row?.business_id as string;
}

/** A route of the salon's business (D-76): `/v1/employer/businesses/{businessId}…`. */
export async function businessRoute(salonId: string, path = ""): Promise<string> {
  return `/v1/employer/businesses/${encodeId("business", await businessOf(salonId))}${path}`;
}

/** The token in the last invite emailed to `to`. */
export function inviteToken(app: App, to: string): string {
  const message = [...app.sent].reverse().find((m) => m.to === to);
  expect(message?.subject).toContain("Join ");
  return new URL(message?.text.match(/https?:\/\/\S+/)?.[0] as string).searchParams.get(
    "token",
  ) as string;
}

/**
 * Someone an owner invited to their business's team, who accepted (D-76): a manager reaching
 * every salon who can't pay, unless `access` says otherwise. `at()` points at the owner's salon.
 */
export async function teamMember(
  app: App,
  owner: SalonPerson,
  access: { role?: "owner" | "manager"; salonIds?: string[] | null; canPay?: boolean } = {},
) {
  const person = await app.person("Member", { kind: "salon" });
  const invited = await owner.api("POST", await businessRoute(owner.salonId, "/team/invites"), {
    email: person.email,
    role: access.role ?? "manager",
    salonIds: access.salonIds ?? null,
    canPay: access.canPay ?? false,
  });
  expect(invited.status).toBe(201);
  const accepted = await person.api("POST", `/v1/invites/${inviteToken(app, person.email)}/accept`);
  expect(accepted.status).toBe(200);
  return asSalon(person, owner.salonId);
}

/** Marks a salon checked (D-62), as staff would: it sees numbers and can reach anyone. */
export async function checkSalon(salonId: string) {
  await query(
    sql`update salons set checked_at = now(), checked_by = 'test' where id = ${decodeId("salon", salonId)}`,
  );
}

/** An employer with their own salon, checked (D-62): it can reach people who haven't applied. */
export async function verifiedSalonOwner(app: App, overrides: Record<string, unknown> = {}) {
  const made = await salonOwner(app, overrides);
  await verifyAbn(made.salon.id);
  await checkSalon(made.salon.id);
  return made;
}

export interface SalonJob {
  id: string;
  path: string;
  slug: string;
  title: string;
  status: string;
  paidVia: string | null;
  pay: string | null;
  hidePay: boolean;
  applicants: number;
  newApplicants: number;
}

export const jobInput = (overrides: Record<string, unknown> = {}) => ({
  title: `Senior Colourist ${uid()}`,
  role: "colourist",
  employmentType: "full_time",
  payMin: 38,
  payMax: 45,
  payPeriod: "hour",
  suburb: "Surry Hills",
  state: "NSW",
  postcode: "2010",
  description: "Lived-in blondes and seamless balayage for a busy, friendly salon. Full column.",
  ...overrides,
});

/** Posts (and by default publishes) a job as the owner. */
export async function postJob(
  owner: SalonPerson,
  overrides: Record<string, unknown> = {},
  publish = true,
) {
  const posted = await owner.api<SalonJob>("POST", owner.at("/jobs"), {
    ...jobInput(overrides),
    publish,
  });
  expect(posted.status).toBe(201);
  return posted.body;
}

/** Someone who signed up with a mobile number only (no email): they're told things by SMS. */
export async function phonePerson(app: App) {
  const phoneNumber = `+6141${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  const post = (path: string, body: unknown) =>
    app.call(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
      body: JSON.stringify(body),
    });
  expect((await post("/v1/auth/phone-number/send-otp", { phoneNumber })).status).toBe(200);
  const smsTo = `sms+${phoneNumber.slice(1)}@local.test`;
  const verified = await post("/v1/auth/phone-number/verify", {
    phoneNumber,
    code: codeFor(app.sent, smsTo),
  });
  expect(verified.status).toBe(200);
  const cookie = verified.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  async function api<T = Record<string, unknown>>(method: string, path: string, body?: unknown) {
    const response = await app.call(path, {
      method,
      headers: {
        Cookie: cookie,
        Origin: APP_ORIGIN,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : {}) as T };
  }
  return { phoneNumber, smsTo, api, email: smsTo };
}
