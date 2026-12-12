/**
 * Sign-in and account fixes from the 2026-12-11 audit (docs/security-audit.md, T-10, T-11,
 * T-16 to T-21). Each test failed before its fix.
 */
import { LIMITS } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import { phoneVerifyFromEnv } from "../src/lib/verify";
import { legacySeeker, type Person, seekerWithProfile, smsTo } from "./fixtures";
import { APP_ORIGIN, codeFor, createTestApp, query } from "./helpers";

const randomIp = () => `10.${Array.from(crypto.getRandomValues(new Uint8Array(3))).join(".")}`;

/** A POST from one IP address, as the website (with an Origin) or the app (without). */
function post(body: unknown, options: { ip?: string; website?: boolean } = {}) {
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(options.website === false ? {} : { Origin: APP_ORIGIN }),
      ...(options.ip ? { "CF-Connecting-IP": options.ip } : {}),
    },
    body: JSON.stringify(body),
  };
}

const mobileOf = async (person: Person) =>
  (await person.api<{ phoneNumber: string }>("GET", "/v1/me")).body.phoneNumber;

/** The log lines written while `fn` runs, parsed. */
async function logged(fn: () => Promise<unknown>): Promise<Record<string, unknown>[]> {
  const lines: Record<string, unknown>[] = [];
  const keep = (...args: unknown[]) => {
    for (const arg of args) {
      if (typeof arg !== "string") continue;
      try {
        lines.push(JSON.parse(arg) as Record<string, unknown>);
      } catch {
        // Not one of ours.
      }
    }
  };
  const log = vi.spyOn(console, "log").mockImplementation(keep);
  const error = vi.spyOn(console, "error").mockImplementation(keep);
  try {
    await fn();
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
  return lines;
}

afterEach(() => vi.restoreAllMocks());

describe("T-16: a stranger can't use up a job seeker's sign-in codes", () => {
  it("from one address, a stranger runs out; the owner, elsewhere, still gets a code", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Lockout");
    const phoneNumber = await mobileOf(seeker);
    const stranger = randomIp();
    const ask = (ip: string) =>
      app.call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, { ip }));
    for (let i = 0; i < LIMITS.otpRequestsPerHour; i++)
      expect((await ask(stranger)).status).toBe(200);
    expect((await ask(stranger)).status).toBe(429);
    expect((await ask(randomIp())).status).toBe(200);
  });

  it("needs many addresses to use it up, and says so in the log without the number", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Spread");
    const phoneNumber = await mobileOf(seeker);
    const ask = (ip: string) =>
      app.call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, { ip }));
    for (let i = 0; i < LIMITS.otpKnownMobilePerHour; i++) {
      // Asking again from the same address the same hour doesn't count again.
      const ip = randomIp();
      expect((await ask(ip)).status).toBe(200);
      expect((await ask(ip)).status).toBe(200);
    }
    let status = 0;
    const lines = await logged(async () => {
      status = (await ask(randomIp())).status;
    });
    expect(status).toBe(429);
    const hit = lines.find((l) => l.event === "code_limit_hit");
    expect(hit).toMatchObject({ scope: "mobile" });
    expect(JSON.stringify(lines)).not.toContain(phoneNumber.slice(1));
  }, 30_000);

  it("still texts a number on no account only a few times, from anywhere", async () => {
    const app = createTestApp();
    const phoneNumber = `+6141${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    const ask = () =>
      app.call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, { ip: randomIp() }));
    for (let i = 0; i < LIMITS.otpMobilePerHour; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
  });
});

describe("T-17: a code asked for without an Origin is logged", () => {
  it("names the address it came from", async () => {
    const app = createTestApp();
    const ip = randomIp();
    const email = `noorigin-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const lines = await logged(() =>
      app.call(
        "/v1/auth/email-otp/send-verification-otp",
        post({ email, type: "sign-in" }, { ip, website: false }),
      ),
    );
    expect(lines.find((l) => l.event === "code_send_without_origin")).toMatchObject({ ip });
  });
});

describe("T-18: a Google or Apple ID token is taken once, to connect as well as to sign in", () => {
  it("refuses the same token on /link-social the second time", async () => {
    const app = createTestApp();
    const person = await app.person("Linker", { kind: "salon" });
    const body = { provider: "google", idToken: { token: `id-${crypto.randomUUID()}` } };
    await person.api("POST", "/v1/auth/link-social", body);
    const again = await person.api<{ code: string }>("POST", "/v1/auth/link-social", body);
    expect(again.status).toBe(401);
    expect(again.body.code).toBe("token_used");
  });
});

describe("T-19: adding a mobile doesn't tell you whether it's on an account", () => {
  it("counts a number on another account the same as a new one", async () => {
    const app = createTestApp();
    const owner = await seekerWithProfile(app, "Taken");
    const taken = await mobileOf(owner);
    // A job seeker whose own mobile came off ("Lost your number?"), adding one again.
    const prober = await legacySeeker(app, "Prober");
    for (let i = 0; i < LIMITS.otpMobilePerHour; i++) {
      expect((await prober.api("POST", "/v1/me/mobile", { phoneNumber: taken })).status).toBe(200);
    }
    expect((await prober.api("POST", "/v1/me/mobile", { phoneNumber: taken })).status).toBe(429);
    expect(app.sent.filter((m) => m.to === smsTo(taken))).toHaveLength(0);
  });
});

describe("T-20: Lost your number? tells the number too", () => {
  it("texts the mobile it took off", async () => {
    const app = createTestApp();
    const seeker = await seekerWithProfile(app, "Lostphone");
    const phoneNumber = await mobileOf(seeker);
    await app.call(
      "/v1/auth/email-otp/send-verification-otp",
      post({ email: seeker.email, type: "sign-in" }),
    );
    const recovered = await app.call(
      "/v1/auth/recover",
      post({ email: seeker.email, otp: codeFor(app.sent, seeker.email) }),
    );
    expect(recovered.status).toBe(200);
    const text = app.sent.find((m) => m.to === smsTo(phoneNumber));
    expect(text?.text).toContain("taken off");
  });
});

describe("T-21: sign-in odds and ends", () => {
  it("refuses a dry run of signing in, and leaves the code usable", async () => {
    const app = createTestApp();
    const email = `dry-${crypto.randomUUID().slice(0, 8)}@example.test`;
    await app.call("/v1/auth/email-otp/send-verification-otp", post({ email, type: "sign-in" }));
    const otp = codeFor(app.sent, email);
    const dry = await app.call("/v1/auth/sign-in/email-otp?dry_run=true", post({ email, otp }));
    expect(dry.status).toBe(400);
    expect((await app.call("/v1/auth/sign-in/email-otp", post({ email, otp }))).status).toBe(200);
  });

  it("takes only a signed session token as a bearer, not the raw one", async () => {
    const app = createTestApp();
    const person = await app.person("Rawtoken");
    const [row] = await query<{ token: string }>(
      sql`select s.token from sessions s join users u on u.id = s.user_id
          where u.email = ${person.email.toLowerCase()}`,
    );
    const raw = await app.call("/v1/me", { headers: { Authorization: `Bearer ${row?.token}` } });
    expect(raw.status).toBe(401);
    const signed = decodeURIComponent(person.cookie.split("=").slice(1).join("="));
    const ok = await app.call("/v1/me", { headers: { Authorization: `Bearer ${signed}` } });
    expect(ok.status).toBe(200);
  });

  it("never sends staff's suspension note back on /get-session", async () => {
    const app = createTestApp();
    const person = await app.person("Sessionuser");
    const session = await person.api<{ user: Record<string, unknown> }>(
      "GET",
      "/v1/auth/get-session",
    );
    expect(session.status).toBe(200);
    expect(session.body.user).not.toHaveProperty("suspendedReason");
  });

  it("logs Twilio Verify's error by its code, not its message (which carries the number)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ code: 60200, message: "Invalid parameter `To`: +61412345678" }),
        { status: 400 },
      ),
    );
    const verify = phoneVerifyFromEnv({
      ENVIRONMENT: "local",
      TWILIO_ACCOUNT_SID: "AC_test",
      TWILIO_AUTH_TOKEN: "token",
      TWILIO_VERIFY_SERVICE_SID: "VA_test",
      TWILIO_LOCAL_REDIRECT: "+61400000999",
    } as Env);
    const lines = await logged(
      () => verify?.start("+61412345678", "sms").catch(() => {}) ?? Promise.resolve(),
    );
    const failed = lines.find((l) => l.event === "twilio_verify_failed");
    expect(failed).toMatchObject({ code: 60200 });
    expect(JSON.stringify(failed)).not.toContain("61412345678");
  });
});

describe("T-10: every local stand-in is shut wherever Cloudflare Access is set", () => {
  it("dev login, /v1/dev/* and /media 404 with ACCESS_AUD set, even with ENVIRONMENT local", async () => {
    const app = createTestApp({ env: { ENVIRONMENT: "local", ACCESS_AUD: "an-audience" } });
    const statuses = {
      devLogin: (await app.call("/v1/auth/dev-login", post({ email: "x@example.test" }))).status,
      devSession: (
        await app.call("/v1/dev/session", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: APP_ORIGIN },
          body: "token=t",
        })
      ).status,
      media: (await app.call("/media/aaaaaaaaaaaaaaaaaaaaaaaa.jpg")).status,
    };
    expect(statuses).toEqual({ devLogin: 404, devSession: 404, media: 404 });
  });
});

describe("T-11: a phone's push token moving to another account is audited", () => {
  it("records the move against the account it left", async () => {
    const app = createTestApp();
    const a = await app.person("Pushfrom");
    const b = await app.person("Pushto");
    const token = Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join("");
    expect((await a.api("PUT", "/v1/me/push-device", { platform: "ios", token })).status).toBe(200);
    expect((await b.api("PUT", "/v1/me/push-device", { platform: "ios", token })).status).toBe(200);
    const rows = await query<{ action: string }>(
      sql`select action from audit_log where action = 'push.device_moved'
          and target_id = (select id::text from users where email = ${a.email.toLowerCase()})`,
    );
    expect(rows).toHaveLength(1);
  });
});
