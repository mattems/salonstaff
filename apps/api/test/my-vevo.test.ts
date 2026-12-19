import { env } from "cloudflare:test";
import { checks, housekeeping, schema } from "@salonstaff/db";
import type { EmailMessage } from "@salonstaff/email";
import { decodeId, encodeId } from "@salonstaff/shared";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type InboundEmail, REFUSAL, receiveEmail } from "../src/lib/inbound-email";
import { PDF, type Person, profileInput, seekerWithProfile, vevoPdf } from "./fixtures";
import { createTestApp, query, withDb } from "./helpers";
import { admin, staffMember } from "./staff";

interface Checks {
  verification: { rightToWork: string; rightToWorkCheckedVia: string | null };
  checks: { id: string; kind: string; status: string }[];
  myVevoAddress: string | null;
}

/** What Cloudflare Email Routing puts on top of a message from Home Affairs that passed its checks. */
const GENUINE =
  "mx.cloudflare.net; dkim=pass header.d=homeaffairs.gov.au header.s=s1; spf=pass smtp.mailfrom=homeaffairs.gov.au; dmarc=pass header.from=homeaffairs.gov.au policy.dmarc=reject";

/** A VEVO email as Home Affairs sends it: from `VEVO-noreply@homeaffairs.gov.au`, with a PDF (D-08). */
function vevoEmail(
  to: string,
  options: {
    /** The top `Authentication-Results`, or null for none. */
    auth?: string | null;
    /** More header lines, under it. */
    extraHeaders?: string[];
    from?: string;
    /** Its PDF: `PDF` (nothing to read) by default, these bytes, or none. */
    pdf?: boolean | Uint8Array;
    html?: string | null;
  } = {},
): string {
  const { auth = GENUINE, from = "VEVO <VEVO-noreply@homeaffairs.gov.au>", pdf = true } = options;
  const html =
    options.html === undefined ? "<p>Visa subclass 417. Work entitlements: ok</p>" : options.html;
  const parts = [
    ...(html === null ? [] : ["--b1", "Content-Type: text/html; charset=utf-8", "", html]),
    ...(pdf
      ? [
          "--b1",
          'Content-Type: application/pdf; name="VEVO.pdf"',
          'Content-Disposition: attachment; filename="VEVO.pdf"',
          "Content-Transfer-Encoding: base64",
          "",
          btoa(String.fromCharCode(...(pdf instanceof Uint8Array ? pdf : PDF))),
        ]
      : []),
    "--b1--",
  ];
  return [
    ...(auth === null ? [] : [`Authentication-Results: ${auth}`]),
    ...(options.extraHeaders ?? []),
    `From: ${from}`,
    `To: ${to}`,
    "Subject: Visa details from VEVO",
    `Message-ID: <${crypto.randomUUID()}@homeaffairs.gov.au>`,
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="b1"',
    "",
    ...parts,
    "",
  ].join("\r\n");
}

/** The notices the email handler sent: when a VEVO email approves itself (D-78). */
const mailed: EmailMessage[] = [];

/** Hands a message to the Worker's email handler, as Email Routing does. */
async function deliver(to: string, raw: string) {
  let rejected: string | null = null;
  const bytes = new TextEncoder().encode(raw);
  const message: InboundEmail = {
    to,
    rawSize: bytes.length,
    raw: new Response(bytes).body as ReadableStream<Uint8Array>,
    setReject: (reason) => {
      rejected = reason;
    },
  };
  const outcome = await withDb((db) =>
    receiveEmail(message, env, db, {
      emailSender: {
        send: async (sent) => {
          mailed.push(sent);
        },
      },
    }),
  );
  return { outcome, rejected: rejected as string | null };
}

const checkRow = (id: string) =>
  withDb(
    async (db) =>
      (await db.select().from(schema.seekerChecks).where(eq(schema.seekerChecks.id, id)))[0],
  );

/** A visa holder whose profile says Alex Taylor, the name in `vevoPdf`'s made-up PDF. */
async function alexTaylor(app: ReturnType<typeof createTestApp>, name: string) {
  const person = await app.person(name);
  const saved = await person.api(
    "PUT",
    "/v1/me/profile",
    profileInput({ firstName: "Alex", lastName: "Taylor" }),
  );
  expect(saved.status).toBe(200);
  return person;
}

async function startMyVevo(seeker: Person) {
  const started = await seeker.api<Checks>("POST", "/v1/me/checks/right-to-work/my-vevo");
  expect(started.status).toBe(201);
  const address = started.body.myVevoAddress as string;
  const id = decodeId("check", started.body.checks[0]?.id as string) as string;
  return { started, address, id };
}

describe("My VEVO (D-08)", () => {
  const app = createTestApp();

  it("gives a visa holder their own address, and the same one while it waits", async () => {
    const seeker = await seekerWithProfile(app, "Visa");
    const { started, address } = await startMyVevo(seeker);
    expect(address).toMatch(/^vevo-[2-9a-hjkmnp-z]{10}@salonstaff\.localhost$/);
    expect(started.body.verification.rightToWork).toBe("requires_input");
    expect(started.body.checks[0]).toMatchObject({
      kind: "right_to_work",
      status: "requires_input",
    });
    const again = await seeker.api<Checks>("POST", "/v1/me/checks/right-to-work/my-vevo");
    expect(again.body.myVevoAddress).toBe(address);
    expect(again.body.checks).toHaveLength(1);
    expect((await seeker.api<Checks>("GET", "/v1/me/checks")).body.myVevoAddress).toBe(address);

    // Nothing for staff yet, and nothing they can decide.
    const queued = await withDb((db) => checks(db).queue());
    const id = decodeId("check", started.body.checks[0]?.id as string) as string;
    expect(queued.some((row) => row.id === id)).toBe(false);
    await expect(
      withDb((db) => checks(db).review(id, "verified", crypto.randomUUID())),
    ).rejects.toThrow(/waiting for the visa holder's VEVO email/);
    const support = await staffMember("support");
    const decided = await admin(support, "POST", `/checks/${encodeId("check", id)}/decision`, {
      decision: "verified",
    });
    expect(decided.status).toBe(409);
  });

  it("files a genuine VEVO email for staff, who decide, and then it's deleted", async () => {
    const seeker = await seekerWithProfile(app, "Filed");
    const { address, id } = await startMyVevo(seeker);

    expect(await deliver(address, vevoEmail(address))).toEqual({
      outcome: "filed",
      rejected: null,
    });
    const first = await checkRow(id);
    expect(first).toMatchObject({ status: "pending" });
    expect(first?.result).toMatchObject({
      basis: "visa",
      emailFrom: "VEVO-noreply@homeaffairs.gov.au",
      emailSubject: "Visa details from VEVO",
    });
    // A PDF with no text to read: staff read it themselves.
    expect(first?.result).not.toHaveProperty("vevo");
    const firstKey = first?.documentKey as string;
    expect(firstKey).toMatch(/\.pdf$/);
    const stored = await env.PRIVATE.get(firstKey);
    expect(stored?.httpMetadata?.contentType).toBe("application/pdf");
    expect(new Uint8Array(await (stored as R2ObjectBody).arrayBuffer())).toEqual(PDF);
    const mine = await seeker.api<Checks>("GET", "/v1/me/checks");
    expect(mine.body.verification.rightToWork).toBe("pending");
    expect(mine.body.myVevoAddress).toBeNull();

    // Sent again before staff decide: the newer one takes its place. Without a PDF, the email's own.
    expect((await deliver(address, vevoEmail(address, { pdf: false }))).outcome).toBe("filed");
    const second = await checkRow(id);
    const secondKey = second?.documentKey as string;
    expect(secondKey).toMatch(/\.html$/);
    expect(await env.PRIVATE.head(firstKey)).toBeNull();
    expect((await env.PRIVATE.get(secondKey))?.httpMetadata?.contentType).toBe(
      "text/html; charset=utf-8",
    );

    // Staff see it in the queue and open it, sandboxed.
    const support = await staffMember("support");
    const queue = await admin<{ data: { id: string; provider: string; document_url: string }[] }>(
      support,
      "GET",
      "/checks?limit=100",
    );
    const row = queue.body.data.find((c) => c.id === encodeId("check", id));
    expect(row).toMatchObject({ provider: "my_vevo" });
    const opened = await admin(support, "GET", `/checks/${encodeId("check", id)}/document`);
    expect(opened.status).toBe(200);
    expect(opened.headers.get("Content-Security-Policy")).toMatch(/^sandbox/);

    const decided = await admin(support, "POST", `/checks/${encodeId("check", id)}/decision`, {
      decision: "verified",
    });
    expect(decided.status).toBe(200);
    expect(await env.PRIVATE.head(secondKey)).toBeNull();
    const after = await checkRow(id);
    // Only the basis and how it was checked stay.
    expect(after?.result).toEqual({ basis: "visa", checkedVia: "VEVO" });
    expect(after).toMatchObject({ status: "verified", documentKey: null });
    expect((await seeker.api<Checks>("GET", "/v1/me/checks")).body.verification).toMatchObject({
      rightToWork: "verified",
      rightToWorkCheckedVia: "VEVO",
    });

    // The address is spent.
    expect(await deliver(address, vevoEmail(address))).toEqual({
      outcome: "closed",
      rejected: REFUSAL,
    });
  });

  it("reads what the VEVO PDF says for staff, never its numbers, and forgets it on decision", async () => {
    // Sam Tester's profile, Alex Taylor's VEVO: it waits for staff.
    const seeker = await seekerWithProfile(app, "ReadPdf");
    const { address, id } = await startMyVevo(seeker);
    const pdf = await vevoPdf();
    expect((await deliver(address, vevoEmail(address, { pdf }))).outcome).toBe("filed");
    const filed = await checkRow(id);
    expect(filed?.result).toMatchObject({
      vevo: {
        name: "Alex Jordan TAYLOR",
        checkedOn: new Date().toISOString().slice(0, 10),
        status: "In Effect",
        expiresOn: null,
        stay: "Indefinite",
        work: "unlimited",
        conditions: [],
      },
    });
    // The document number and grant date stay in the PDF, never in the database (D-03).
    expect(JSON.stringify(filed?.result)).not.toMatch(/000000000|2024-10-15|October/);

    // Staff get it with the check.
    const support = await staffMember("support");
    const queue = await admin<{ data: { id: string; details: { vevo?: { work: string } } }[] }>(
      support,
      "GET",
      "/checks?limit=100",
    );
    expect(queue.body.data.find((c) => c.id === encodeId("check", id))?.details.vevo).toMatchObject(
      { work: "unlimited" },
    );

    await admin(support, "POST", `/checks/${encodeId("check", id)}/decision`, {
      decision: "verified",
    });
    expect((await checkRow(id))?.result).toEqual({ basis: "visa", checkedVia: "VEVO" });
  });

  it("approves a VEVO email that passes everything, and staff double-check it (D-78)", async () => {
    const seeker = await alexTaylor(app, "Approved");
    const { address, id } = await startMyVevo(seeker);
    expect(await deliver(address, vevoEmail(address, { pdf: await vevoPdf() }))).toEqual({
      outcome: "approved",
      rejected: null,
    });
    const approved = await checkRow(id);
    expect(approved).toMatchObject({ status: "verified", reviewedBy: null });
    expect(approved?.reference).toMatch(/^SSV-/);
    expect(approved?.result).toMatchObject({
      approvedAutomatically: true,
      vevo: { work: "unlimited" },
    });
    const key = approved?.documentKey as string;
    expect(await env.PRIVATE.head(key)).not.toBeNull();

    // Verified at once, and told so as when staff verify it.
    expect((await seeker.api<Checks>("GET", "/v1/me/checks")).body.verification).toMatchObject({
      rightToWork: "verified",
      rightToWorkCheckedVia: "VEVO",
    });
    expect(mailed.find((m) => m.to === seeker.email)?.subject).toBe(
      "Your right to work is verified",
    );

    // Staff find it in the double-check list, not the queue, and open its email.
    const support = await staffMember("support");
    const listed = async (status: string) =>
      (
        await admin<{ data: { id: string }[] }>(
          support,
          "GET",
          `/checks?status=${status}&limit=100`,
        )
      ).body.data.some((c) => c.id === encodeId("check", id));
    expect(await listed("double_check")).toBe(true);
    expect(await listed("pending")).toBe(false);
    const queues = await admin<{ double_checks: number }>(support, "GET", "/queues");
    expect(queues.body.double_checks).toBeGreaterThanOrEqual(1);
    expect((await admin(support, "GET", `/checks/${encodeId("check", id)}/document`)).status).toBe(
      200,
    );
    // It's decided already: there's nothing to decide.
    const decided = await admin(support, "POST", `/checks/${encodeId("check", id)}/decision`, {
      decision: "verified",
    });
    expect(decided.status).toBe(409);

    // It looks right: the email goes, as on any decision, and the approval stands.
    const looked = await admin(support, "POST", `/checks/${encodeId("check", id)}/double-checked`);
    expect(looked.status).toBe(200);
    expect(await env.PRIVATE.head(key)).toBeNull();
    const after = await checkRow(id);
    expect(after).toMatchObject({ status: "verified", documentKey: null });
    expect(after?.result).toEqual({ basis: "visa", checkedVia: "VEVO" });
    expect(after?.reviewedBy).not.toBeNull();
    expect(await listed("double_check")).toBe(false);
    const again = await admin(support, "POST", `/checks/${encodeId("check", id)}/double-checked`);
    expect(again.status).toBe(409);

    // The address is spent.
    expect((await deliver(address, vevoEmail(address, { pdf: await vevoPdf() }))).outcome).toBe(
      "closed",
    );
  });

  it("leaves to staff a VEVO email that doesn't pass everything", async () => {
    for (const [name, pdf] of [
      ["Limited", { work: "The Visa Holder has limited Work Entitlements" }],
      ["Stale", { checkedOn: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }],
    ] as const) {
      const seeker = await alexTaylor(app, name);
      const { address, id } = await startMyVevo(seeker);
      expect(
        (await deliver(address, vevoEmail(address, { pdf: await vevoPdf(pdf) }))).outcome,
      ).toBe("filed");
      expect(await checkRow(id)).toMatchObject({ status: "pending" });
      expect(mailed.some((m) => m.to === seeker.email)).toBe(false);
    }
  });

  it("deletes the email when staff unverify a check that approved itself", async () => {
    const seeker = await alexTaylor(app, "Unverified");
    const { address, id } = await startMyVevo(seeker);
    expect((await deliver(address, vevoEmail(address, { pdf: await vevoPdf() }))).outcome).toBe(
      "approved",
    );
    const key = (await checkRow(id))?.documentKey as string;
    const support = await staffMember("support");
    const unverified = await admin(support, "POST", `/checks/${encodeId("check", id)}/unverify`, {
      reason: "This VEVO check is for someone else.",
    });
    expect(unverified.status).toBe(200);
    expect(await env.PRIVATE.head(key)).toBeNull();
    const after = await checkRow(id);
    expect(after).toMatchObject({ status: "failed", documentKey: null, reference: null });
    expect(after?.result).toEqual({ basis: "visa", checkedVia: "VEVO" });
  });

  it("deletes the email of one nobody double-checked in 14 days, and the approval stands", async () => {
    const seeker = await alexTaylor(app, "Lapsed");
    const { address, id } = await startMyVevo(seeker);
    expect((await deliver(address, vevoEmail(address, { pdf: await vevoPdf() }))).outcome).toBe(
      "approved",
    );
    const key = (await checkRow(id))?.documentKey as string;
    const { evidenceKeys: early } = await withDb((db) => housekeeping(db).lapseDoubleChecks());
    expect(early).not.toContain(key);
    await query(
      sql`update seeker_checks set decided_at = now() - interval '15 days' where id = ${id}`,
    );
    const { evidenceKeys } = await withDb((db) => housekeeping(db).lapseDoubleChecks());
    expect(evidenceKeys).toContain(key);
    const after = await checkRow(id);
    expect(after).toMatchObject({ status: "verified", documentKey: null });
    expect(after?.result).toEqual({ basis: "visa", checkedVia: "VEVO" });
  });

  it("turns away anything Home Affairs didn't send", async () => {
    const seeker = await seekerWithProfile(app, "Forged");
    const { address, id } = await startMyVevo(seeker);
    // Told nothing about why: the same words as an address that doesn't exist.
    const refused = { outcome: "not_home_affairs", rejected: REFUSAL };

    // Cloudflare found it wasn't Home Affairs'.
    expect(
      await deliver(
        address,
        vevoEmail(address, {
          auth: "mx.cloudflare.net; dkim=none; spf=fail smtp.mailfrom=example.com; dmarc=fail header.from=homeaffairs.gov.au",
        }),
      ),
    ).toEqual(refused);
    // A pass written by the sender, under Cloudflare's own.
    expect(
      await deliver(
        address,
        vevoEmail(address, {
          auth: "mx.cloudflare.net; dkim=none; dmarc=none",
          extraHeaders: [`Authentication-Results: ${GENUINE}`],
        }),
      ),
    ).toEqual(refused);
    // Nobody's checks at all.
    expect(await deliver(address, vevoEmail(address, { auth: null }))).toEqual(refused);
    // Genuine, but not from Home Affairs.
    expect(
      await deliver(
        address,
        vevoEmail(address, {
          from: "someone@example.com",
          auth: "mx.cloudflare.net; dkim=pass header.d=example.com; dmarc=pass header.from=example.com",
        }),
      ),
    ).toEqual(refused);
    expect(await checkRow(id)).toMatchObject({ status: "requires_input", documentKey: null });

    // From Home Affairs, but with nothing in it.
    expect(await deliver(address, vevoEmail(address, { pdf: false, html: null }))).toEqual({
      outcome: "empty",
      rejected: REFUSAL,
    });
  });

  it("gives staff 30 days from when the email came, however long it took to send", async () => {
    const seeker = await seekerWithProfile(app, "Slow");
    const { address, id } = await startMyVevo(seeker);
    await query(
      sql`update seeker_checks set created_at = now() - interval '40 days' where id = ${id}`,
    );
    expect((await deliver(address, vevoEmail(address))).outcome).toBe("filed");
    const { evidenceKeys } = await withDb((db) => housekeeping(db).purgeStaleEvidence());
    const key = (await checkRow(id))?.documentKey as string;
    expect(evidenceKeys).not.toContain(key);
    expect(await checkRow(id)).toMatchObject({ status: "pending" });
  }, 30_000);

  it("turns away mail to any other address", async () => {
    expect(REFUSAL).toBe("No such address.");
    for (const to of [
      "vevo-k7x2m9qd4h@salonstaff.localhost",
      "hello@salonstaff.localhost",
      "vevo-k7x2m9qd4h@example.com",
    ]) {
      expect(await deliver(to, vevoEmail(to))).toEqual({
        outcome: "unknown_address",
        rejected: REFUSAL,
      });
    }
  });

  it("drops the waiting check if they're a citizen after all, and points old apps to My VEVO", async () => {
    const seeker = await seekerWithProfile(app, "Changed");
    const { address, id } = await startMyVevo(seeker);
    const visa = await seeker.api<{ errors: { path: string }[] }>(
      "POST",
      "/v1/me/checks/right-to-work",
      { basis: "visa", visaGrantNumber: "1234567890123" },
    );
    expect(visa.status).toBe(400);
    expect(visa.body.errors[0]?.path).toBe("basis");

    const citizen = await seeker.api<Checks>("POST", "/v1/me/checks/right-to-work", {
      basis: "citizen",
    });
    expect(citizen.status).toBe(201);
    expect(citizen.body.verification.rightToWork).toBe("pending");
    expect(citizen.body.myVevoAddress).toBeNull();
    expect(citizen.body.checks).toHaveLength(1);
    expect(await checkRow(id)).toBeUndefined();
    // Its address goes with it.
    expect((await deliver(address, vevoEmail(address))).outcome).toBe("unknown_address");
    // And My VEVO can't start while that waits for staff.
    expect((await seeker.api("POST", "/v1/me/checks/right-to-work/my-vevo")).status).toBe(409);
  });
});
