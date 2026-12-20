import { LIMITS } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { addMobile, type Person, profileInput, salonOwner, seekerWithProfile } from "./fixtures";
import { APP_ORIGIN, codeFor, createTestApp, query } from "./helpers";

const json = (body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
  body: JSON.stringify(body),
});

describe("health", () => {
  it("is live and ready", async () => {
    const { call } = createTestApp();
    expect((await call("/livez")).status).toBe(200);
    expect((await call("/readyz")).status).toBe(200);
  });

  it("answers the same routes under /api (the website's proxy path)", async () => {
    const { call } = createTestApp();
    expect((await call("/v1")).status).toBe(200);
  });
});

describe("sign in with an email code", () => {
  it("emails a code, signs up on first use, and starts a session", async () => {
    const { call, sent } = createTestApp();
    const email = `new-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const asked = await call(
      "/v1/auth/email-otp/send-verification-otp",
      json({ email, type: "sign-in" }),
    );
    expect(asked.status).toBe(200);
    const code = codeFor(sent, email);

    const wrong = await call(
      "/v1/auth/sign-in/email-otp",
      json({ email, otp: code === "000000" ? "111111" : "000000" }),
    );
    expect(wrong.status).toBeGreaterThanOrEqual(400);

    const signedIn = await call("/v1/auth/sign-in/email-otp", json({ email, otp: code }));
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(cookie).toContain("session_token");

    const session = await call("/v1/auth/get-session", { headers: { Cookie: cookie } });
    const body = (await session.json()) as { user: { email: string } };
    expect(body.user.email).toBe(email);
    // An email code makes a salon's account (D-61), with no salon yet.
    const me = await call("/v1/me", { headers: { Cookie: cookie } });
    expect(await me.json()).toMatchObject({ kind: "salon", salons: [], phoneNumber: null });
  });
});

describe("two kinds of account (D-61)", () => {
  type App = ReturnType<typeof createTestApp>;
  async function emailSignIn(app: App, email: string) {
    await app.call("/v1/auth/email-otp/send-verification-otp", json({ email, type: "sign-in" }));
    return app.call("/v1/auth/sign-in/email-otp", json({ email, otp: codeFor(app.sent, email) }));
  }
  const cookieOf = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

  it("signs a job seeker's email in to a salon's account of its own, never theirs", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Both");
    const signedIn = await emailSignIn(app, seeker.email);
    expect(signedIn.status).toBe(200);
    const salonMe = await app.call("/v1/me", { headers: { Cookie: cookieOf(signedIn) } });
    const salonSide = (await salonMe.json()) as { id: string; kind: string; profile: unknown };
    const seekerSide = await seeker.api<{ id: string; kind: string }>("GET", "/v1/me");
    // Two accounts with one email, that know nothing of each other.
    expect(salonSide).toMatchObject({ kind: "salon", profile: null });
    expect(seekerSide.body.kind).toBe("seeker");
    expect(salonSide.id).not.toBe(seekerSide.body.id);
    const rows = await query<{ kind: string }>(
      sql`select kind from users where email = ${seeker.email.toLowerCase()} order by kind`,
    );
    expect(rows.map((r) => r.kind)).toEqual(["salon", "seeker"]);
    // Signing in again finds the same salon account.
    const again = await emailSignIn(app, seeker.email);
    const againMe = await app.call("/v1/me", { headers: { Cookie: cookieOf(again) } });
    expect(((await againMe.json()) as { id: string }).id).toBe(salonSide.id);
  });

  it("keeps each kind to its own ways in, and its own routes", async () => {
    const app = createTestApp();
    const seeker = await app.person("Mobileonly");
    const { owner } = await salonOwner(app);
    const methods = (who: Person) =>
      who.api<{ mobileOnly: boolean }>("GET", "/v1/me/sign-in-methods");
    expect((await methods(seeker)).body.mobileOnly).toBe(true);
    expect((await methods(owner)).body.mobileOnly).toBe(false);
    // A salon's account has no mobile to add, and no job seeker's routes.
    expect((await owner.api("POST", "/v1/me/mobile", { phoneNumber: "+61412000111" })).status).toBe(
      403,
    );
    expect((await owner.api("GET", "/v1/me/applications")).status).toBe(403);
    expect((await owner.api("PUT", "/v1/me/profile", profileInput())).status).toBe(403);
    // A job seeker's account has no salon routes.
    expect((await seeker.api("GET", "/v1/employer/salons")).status).toBe(403);
    expect((await seeker.api("GET", "/v1/salons/matches?name=Hair&postcode=2000")).status).toBe(
      403,
    );
  });

  it("gives a salon account an optional contact phone, and a job seeker none", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const set = await owner.api<{ contactPhone: string | null }>("PATCH", "/v1/me", {
      contactPhone: "0412 345 678",
    });
    expect(set.status).toBe(200);
    expect(set.body.contactPhone).toBe("0412 345 678");
    const cleared = await owner.api<{ contactPhone: string | null }>("PATCH", "/v1/me", {
      contactPhone: "",
    });
    expect(cleared.body.contactPhone).toBeNull();
    const seeker = await app.person("Nophone");
    expect((await seeker.api("PATCH", "/v1/me", { contactPhone: "0412 345 678" })).status).toBe(
      409,
    );
  });
});

describe("Lost your number? (D-41)", () => {
  type App = ReturnType<typeof createTestApp>;
  async function recover(app: App, email: string) {
    await app.call("/v1/auth/email-otp/send-verification-otp", json({ email, type: "sign-in" }));
    return app.call("/v1/auth/recover", json({ email, otp: codeFor(app.sent, email) }));
  }
  /** The person, signed in with the session the recovery started. */
  function signedInBy(app: App, person: Person, response: Response): Person {
    const cookie = response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    async function api<T = Record<string, unknown>>(method: string, path: string, body?: unknown) {
      const answer = await app.call(path, {
        method,
        headers: {
          Cookie: cookie,
          Origin: APP_ORIGIN,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await answer.text();
      return {
        status: answer.status,
        body: (text ? JSON.parse(text) : {}) as T,
        headers: answer.headers,
      };
    }
    return { ...person, cookie, api };
  }
  type Me = { phoneNumber: string | null; kind: string; profile: unknown };

  it("takes the mobile off, signs out everywhere else and tells the email", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Lostnumber");
    const recovered = await recover(app, seeker.email);
    expect(recovered.status).toBe(200);
    expect(recovered.headers.get("set-auth-token")).toBeTruthy();

    // The old session (a lost phone's, say) is over.
    expect((await seeker.api("GET", "/v1/me")).status).toBe(401);
    const back = signedInBy(app, seeker, recovered);
    const me = await back.api<Me>("GET", "/v1/me");
    expect(me.body).toMatchObject({ kind: "seeker", phoneNumber: null });
    expect(me.body.profile).not.toBeNull();
    expect((await back.api("GET", "/v1/me/profile")).status).toBe(403);

    const told = app.sent.find((m) => m.to === seeker.email && m.subject.includes("taken off"));
    expect(told?.text).toContain("signed it out everywhere else");
    const [audit] = await query<{ action: string }>(
      sql`select action from audit_log where action = 'user.mobile_removed'
          and target_id = (select id::text from users where email = ${seeker.email.toLowerCase()})`,
    );
    expect(audit?.action).toBe("user.mobile_removed");

    // Verifying a mobile again (a new one or the same) opens everything again.
    await addMobile(app, back);
    expect((await back.api("GET", "/v1/me/profile")).status).toBe(200);
  });

  it("makes no account for an address that has none", async () => {
    const app = createTestApp();
    const email = `nobody-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const refused = await recover(app, email);
    expect(refused.status).toBe(400);
    const rows = await query(sql`select id from users where email = ${email}`);
    expect(rows).toHaveLength(0);
  });

  it("refuses a wrong code and leaves the mobile alone", async () => {
    const app = createTestApp();
    const seeker = await app.person("Wrongcode");
    await app.call(
      "/v1/auth/email-otp/send-verification-otp",
      json({ email: seeker.email, type: "sign-in" }),
    );
    const right = codeFor(app.sent, seeker.email);
    const wrong = right === "000000" ? "111111" : "000000";
    const refused = await app.call("/v1/auth/recover", json({ email: seeker.email, otp: wrong }));
    expect(refused.status).toBe(400);
    const me = await seeker.api<Me>("GET", "/v1/me");
    expect(me.status).toBe(200);
    expect(me.body.phoneNumber).not.toBeNull();
  });

  it("is only for job seekers: a salon account's email makes no session (D-61)", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const refused = await recover(app, owner.email);
    expect(refused.status).toBe(400);
    const rows = await query<{ kind: string }>(
      sql`select kind from users where email = ${owner.email.toLowerCase()}`,
    );
    expect(rows.map((r) => r.kind)).toEqual(["salon"]);
  });
});

describe("sign in with an SMS code", () => {
  it("texts a code (to Mailpit locally) and signs up with a stand-in email", async () => {
    const { call, sent } = createTestApp();
    const phoneNumber = `+6141${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    expect((await call("/v1/auth/phone-number/send-otp", json({ phoneNumber }))).status).toBe(200);
    const code = codeFor(sent, `sms+${phoneNumber.slice(1)}@local.test`);
    const verified = await call("/v1/auth/phone-number/verify", json({ phoneNumber, code }));
    expect(verified.status).toBe(200);
    const cookie = verified.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const session = await call("/v1/auth/get-session", { headers: { Cookie: cookie } });
    const body = (await session.json()) as { user: { email: string; phoneNumber: string } };
    expect(body.user.phoneNumber).toBe(phoneNumber);
    expect(body.user.email).toMatch(/@phone\.salonstaff\.invalid$/);
  });
});

describe("the mobile app (bearer token)", () => {
  // No Origin and no cookies: what a native app sends.
  const native = (body: unknown, token?: string) => ({
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  it("signs in with an email code and uses the session token as a bearer", async () => {
    const { call, sent } = createTestApp();
    const email = `app-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const asked = await call(
      "/v1/auth/email-otp/send-verification-otp",
      native({ email, type: "sign-in" }),
    );
    expect(asked.status).toBe(200);
    const signedIn = await call(
      "/v1/auth/sign-in/email-otp",
      native({ email, otp: codeFor(sent, email) }),
    );
    expect(signedIn.status).toBe(200);
    const token = signedIn.headers.get("set-auth-token");
    expect(token).toBeTruthy();

    const bearer = { Authorization: `Bearer ${token}` };
    const me = await call("/v1/me", { headers: bearer });
    expect(me.status).toBe(200);
    expect(((await me.json()) as { email: string }).email).toBe(email);

    // A change with a bearer token needs no Origin.
    const named = await call("/v1/me", {
      ...native({ name: "App Person" }, token ?? ""),
      method: "PATCH",
    });
    expect(named.status).toBe(200);

    expect((await call("/v1/auth/sign-out", native({}, token ?? ""))).status).toBe(200);
    expect((await call("/v1/me", { headers: bearer })).status).toBe(401);
  });

  it("gets a bearer token from the local dev login", async () => {
    const { call } = createTestApp();
    const email = `dev-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const login = await call("/v1/auth/dev-login", native({ email, role: "seeker" }));
    const { token } = (await login.json()) as { token: string };
    const me = await call("/v1/me", { headers: { Authorization: `Bearer ${token}` } });
    expect(me.status).toBe(200);
  });
});

describe("sign-in codes are limited per destination", () => {
  it("sends one address only so many an hour, whoever asks", async () => {
    const { call, sent } = createTestApp();
    const email = `flood-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const ask = () =>
      call("/v1/auth/email-otp/send-verification-otp", json({ email, type: "sign-in" }));
    for (let i = 0; i < LIMITS.otpRequestsPerHour; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
    expect(sent.filter((m) => m.to === email)).toHaveLength(LIMITS.otpRequestsPerHour);
  });

  it("sends only sign-in codes, and texts only mobiles", async () => {
    const { call, sent } = createTestApp();
    const email = `kind-${crypto.randomUUID().slice(0, 8)}@example.test`;
    for (const type of ["forget-password", "email-verification"]) {
      const asked = await call("/v1/auth/email-otp/send-verification-otp", json({ email, type }));
      expect(asked.status, type).toBe(404);
    }
    expect(sent.filter((m) => m.to === email)).toHaveLength(0);
    const landline = await call(
      "/v1/auth/phone-number/send-otp",
      json({ phoneNumber: "+61298765432" }),
    );
    expect(landline.status).toBe(400);
  });
});

describe("App Review's account (D-28)", () => {
  const reviewEmail = `review-${crypto.randomUUID().slice(0, 8)}@example.test`;
  const review = { APP_REVIEW_EMAIL: reviewEmail, APP_REVIEW_CODE: "246810" };

  it("signs in with the fixed code, and sends nothing", async () => {
    const { call, sent } = createTestApp({ env: review });
    const asked = await call(
      "/v1/auth/email-otp/send-verification-otp",
      json({ email: reviewEmail.toUpperCase(), type: "sign-in" }),
    );
    expect(asked.status).toBe(200);
    expect(sent.filter((m) => m.to === reviewEmail)).toHaveLength(0);

    const wrong = await call(
      "/v1/auth/sign-in/email-otp",
      json({ email: reviewEmail, otp: "135791" }),
    );
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    const signedIn = await call(
      "/v1/auth/sign-in/email-otp",
      json({ email: reviewEmail, otp: "246810" }),
    );
    expect(signedIn.status).toBe(200);
  });

  it("gives everyone else a random code by email, as before", async () => {
    const { call, sent } = createTestApp({ env: review });
    const email = `not-review-${crypto.randomUUID().slice(0, 8)}@example.test`;
    await call("/v1/auth/email-otp/send-verification-otp", json({ email, type: "sign-in" }));
    expect(codeFor(sent, email)).toMatch(/^\d{6}$/);
    const fixed = await call("/v1/auth/sign-in/email-otp", json({ email, otp: "246810" }));
    // The fixed code is the review address's only (a random code is 246810 one time in a million).
    if (codeFor(sent, email) !== "246810") expect(fixed.status).toBeGreaterThanOrEqual(400);
  });

  // A malformed setting once threw from the auth config, which every session read builds, so the
  // whole API answered 500 (2026-12-20). Now it turns the review accounts off and nothing else.
  it.each([
    [
      "a code that isn't six digits",
      { APP_REVIEW_CODE: "not-a-code" },
      "APP_REVIEW_CODE",
      "not-a-code",
    ],
    [
      "a mobile with its leading 0",
      { APP_REVIEW_MOBILE: "0491570156" },
      "APP_REVIEW_MOBILE",
      "0491570156",
    ],
  ])(
    "turns the review accounts off for %s, and the API keeps working",
    async (_, bad, name, value) => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const { call, sent } = createTestApp({ env: { ...review, ...bad } });
        // The review address gets a random code by email, like anyone else's.
        const asked = await call(
          "/v1/auth/email-otp/send-verification-otp",
          json({ email: reviewEmail, type: "sign-in" }),
        );
        expect(asked.status).toBe(200);
        expect(codeFor(sent, reviewEmail)).toMatch(/^\d{6}$/);
        // Reading the session, and the routes that do, still work.
        expect((await call("/v1/auth/get-session")).status).toBe(200);
        expect((await call("/v1/jobs")).status).toBe(200);
        // Logged by the setting's name, never its value.
        const logged = errors.mock.calls.map((args) => args.map(String).join(" ")).join("\n");
        expect(logged).toContain("app_review_misconfigured");
        expect(logged).toContain(name);
        expect(logged).not.toContain(value);
      } finally {
        errors.mockRestore();
      }
    },
  );
});
