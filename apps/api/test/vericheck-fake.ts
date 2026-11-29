/**
 * A stand-in for Vericheck's API in test mode, behind the SDK's `fetch`: it makes sessions,
 * serves its signing keys, forgets people, and plays out each session's `test_outcome` as
 * Vericheck does (`retry` needs one more attempt, then approves). Receipts are signed with its own
 * Ed25519 key and webhooks with its own `whsec_` secret, so the API checks both for real.
 */
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { Webhook } from "standardwebhooks";

export const TEST_KEY = "vck_test_salonstaff_tests";
export const SERVICE_ID = "svc_salonstaff_tests";

interface FakeSession {
  id: string;
  reference: string;
  request: Record<string, unknown>;
  remember: boolean;
  redirect_url: string | undefined;
  /** `real`: Vericheck runs its real checks on the photos. Here they pass. */
  test_outcome: "approved" | "rejected" | "retry" | "real";
  attempts: number;
}

/** The name Vericheck read from the document. */
export interface IdName {
  given_names: string;
  family_name: string;
}

const randomId = (prefix: string) => `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;

function randomSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `whsec_${btoa(String.fromCharCode(...bytes))}`;
}

export async function fakeVericheck(options: { forgetFails?: boolean } = {}) {
  const { publicKey, privateKey } = await generateKeyPair("EdDSA", { crv: "Ed25519" });
  const jwk = { ...(await exportJWK(publicKey)), kid: "test-1", alg: "EdDSA", use: "sig" };
  const webhookSecret = randomSecret();
  const sessions = new Map<string, FakeSession>();
  const created: (FakeSession & { authorization: string | null })[] = [];
  const forgotten: string[] = [];
  let forgetFails = options.forgetFails ?? false;

  const reply = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  const send: typeof fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    if (url.pathname === "/.well-known/jwks.json") return reply(200, { keys: [jwk] });
    if (request.headers.get("Authorization") !== `Bearer ${TEST_KEY}`) {
      return reply(401, { error: "unauthorized", message: "Bad key" });
    }
    if (request.method === "POST" && url.pathname === "/v1/sessions") {
      const body = (await request.json()) as Record<string, unknown>;
      const session: FakeSession = {
        id: randomId("ses"),
        reference: String(body.reference),
        request: (body.request ?? {}) as Record<string, unknown>,
        remember: body.remember !== false,
        redirect_url: body.redirect_url as string | undefined,
        test_outcome: (body.test_outcome as FakeSession["test_outcome"]) ?? "approved",
        attempts: 0,
      };
      sessions.set(session.id, session);
      created.push({ ...session, authorization: request.headers.get("Authorization") });
      const token = randomId("cap");
      return reply(201, {
        id: session.id,
        kind: "identity",
        reference: session.reference,
        request: session.request,
        remember: session.remember,
        mode: "test",
        test_outcome: session.test_outcome,
        person_id: null,
        status: "created",
        capture_url: `http://vericheck.test/capture/${token}`,
        capture_token: token,
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        receipt_id: null,
        receipt: null,
        reason: null,
      });
    }
    const person = url.pathname.match(/^\/v1\/people\/([^/]+)$/);
    if (request.method === "DELETE" && person) {
      if (forgetFails) return reply(503, { error: "unavailable", message: "Down" });
      forgotten.push(decodeURIComponent(person[1] as string));
      return new Response(null, { status: 204 });
    }
    return reply(404, { error: "not_found", message: `No ${request.method} ${url.pathname}` });
  };

  /** A receipt as Vericheck signs it. `signWith` another key to forge one. */
  async function receiptFor(
    session: FakeSession,
    personId: string | null,
    idName: IdName,
    signWith: CryptoKey = privateKey,
  ) {
    const name = session.request.name ? idName : undefined;
    return new SignJWT({
      vericheck: {
        v: 1,
        kind: "identity",
        session: session.id,
        level: "document_and_liveness",
        capture: "app",
        attested: false,
        mode: "test",
        ...(name ? { name } : {}),
        ...(session.request.age_over
          ? { age_over: { age: session.request.age_over, met: true } }
          : {}),
        ...(session.request.document
          ? { document: { type: "passport", issuing_country: "AUS", expiry_date: "2031-01-01" } }
          : {}),
        ...(personId ? { person_id: personId } : {}),
        possible_duplicates: [],
        checks: {},
        evidence: { sha256: [], deleted_at: null },
      },
    })
      .setProtectedHeader({ alg: "EdDSA", typ: "vericheck-receipt+jwt", kid: "test-1" })
      .setJti(randomId("rcp"))
      .setSubject(session.reference)
      .setAudience(SERVICE_ID)
      .setIssuer("http://vericheck.test")
      .setIssuedAt()
      .sign(signWith);
  }

  /** A webhook delivery, signed. `secret` another one to forge it; `id` to repeat a delivery. */
  function delivery(
    type: string,
    data: Record<string, unknown>,
    options: { id?: string; secret?: string } = {},
  ) {
    const id = options.id ?? randomId("msg");
    const body = JSON.stringify({ type, timestamp: new Date().toISOString(), data });
    const at = new Date();
    const signature = new Webhook(options.secret ?? webhookSecret).sign(id, at, body);
    return {
      id,
      body,
      headers: {
        "Content-Type": "application/json",
        "webhook-id": id,
        "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
        "webhook-signature": signature,
      },
    };
  }

  /**
   * The person finishes one attempt at capture. Returns the webhook Vericheck sends, or null when
   * a `retry` session asks for another attempt (no event: the session goes on).
   */
  async function finish(sessionId: string, extra: { forgeReceipt?: boolean; name?: IdName } = {}) {
    const session = sessions.get(sessionId);
    if (!session) throw new Error(`No fake session ${sessionId}`);
    session.attempts++;
    if (session.test_outcome === "retry" && session.attempts === 1) return null;
    if (session.test_outcome === "rejected") {
      return delivery("session.rejected", {
        session_id: session.id,
        reference: session.reference,
        kind: "identity",
        mode: "test",
      });
    }
    const personId = session.remember ? randomId("per") : null;
    const other = extra.forgeReceipt
      ? (await generateKeyPair("EdDSA", { crv: "Ed25519" })).privateKey
      : privateKey;
    const name = extra.name ?? { given_names: "SAM", family_name: "TESTER" };
    const receipt = await receiptFor(session, personId, name, other);
    return delivery("session.approved", {
      session_id: session.id,
      reference: session.reference,
      kind: "identity",
      mode: "test",
      person_id: personId,
      receipt_id: randomId("rcp"),
      receipt,
    });
  }

  return {
    send,
    webhookSecret,
    created,
    forgotten,
    finish,
    delivery,
    setForgetFails: (fails: boolean) => {
      forgetFails = fails;
    },
    /** The env that points the API at this fake. */
    env: {
      VERICHECK_KEY: TEST_KEY,
      VERICHECK_URL: "http://vericheck.test",
      VERICHECK_APP: SERVICE_ID,
      VERICHECK_WEBHOOK_SECRET: webhookSecret,
    },
  };
}
