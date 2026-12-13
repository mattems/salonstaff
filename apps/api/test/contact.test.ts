/** The contact form (D-66): validation, Turnstile, the limits, and the email to support. */
import { BRAND, CONTACT_FORM_LIMITS } from "@salonstaff/shared";
import { describe, expect, it } from "vitest";
import type { HumanCheck } from "../src/lib/turnstile";
import { APP_ORIGIN, createTestApp } from "./helpers";

/** Turnstile's stand-in: "good" is a person, anything else isn't. */
const turnstile: HumanCheck = { verify: async (token) => token === "good" };

const unique = () => crypto.randomUUID().slice(0, 8);
const randomIp = () => `10.${Array.from(crypto.getRandomValues(new Uint8Array(3))).join(".")}`;

const message = (overrides: Record<string, unknown> = {}) => ({
  subject: "billing",
  name: `Sam ${unique()}`,
  email: `sam-${unique()}@example.test`,
  preferredContact: "email",
  message: "Can I get an invoice for last month's featured job?",
  page: "/for-salons",
  ...overrides,
});

/** A POST as the website (an Origin) or as the app (none), from one IP address. */
function post(
  body: unknown,
  options: { website?: boolean; token?: string; ip?: string; dryRun?: boolean } = {},
): [string, RequestInit] {
  return [
    options.dryRun ? "/v1/contact?dry_run=true" : "/v1/contact",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(options.website === false ? {} : { Origin: APP_ORIGIN }),
        ...(options.token ? { "X-Turnstile-Token": options.token } : {}),
        "CF-Connecting-IP": options.ip ?? randomIp(),
      },
      body: JSON.stringify(body),
    },
  ];
}

describe("POST /v1/contact (D-66)", () => {
  it("emails support, with replies going to the sender, and nothing to the sender", async () => {
    const { call, sent } = createTestApp({ humanCheck: turnstile });
    const body = message({ phone: "0412 345 678" });
    const res = await call(...post(body, { token: "good" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: true });
    const mine = sent.filter((m) => m.text.includes(body.name));
    expect(mine).toHaveLength(1);
    const email = mine[0];
    expect(email?.to).toBe(BRAND.supportEmail);
    expect(email?.replyTo).toBe(body.email);
    expect(email?.subject).toBe(`Contact form: Billing and payments: ${body.name}`);
    expect(email?.text).toContain(body.message);
    expect(email?.text).toContain("Phone: +61412345678");
    expect(email?.text).toContain("Reply by: Email");
    expect(email?.text).toContain("Account: Not signed in");
    expect(email?.text).toContain("Sent from: /for-salons");
    expect(sent.some((m) => m.to === body.email)).toBe(false);
  });

  it("checks the fields", async () => {
    const { call, sent } = createTestApp();
    const ask = async (body: unknown) => {
      const res = await call(...post(body));
      return {
        status: res.status,
        paths: ((await res.json()) as { errors?: { path: string }[] }).errors?.map((e) => e.path),
      };
    };
    expect(await ask({})).toMatchObject({ status: 400 });
    expect(await ask(message({ subject: "anything" }))).toEqual({
      status: 400,
      paths: ["subject"],
    });
    expect(await ask(message({ email: undefined }))).toEqual({ status: 400, paths: ["email"] });
    expect(await ask(message({ preferredContact: "phone" }))).toEqual({
      status: 400,
      paths: ["phone"],
    });
    expect(await ask(message({ phone: "12345" }))).toEqual({ status: 400, paths: ["phone"] });
    expect(await ask(message({ message: "Hi" }))).toEqual({ status: 400, paths: ["message"] });
    expect(await ask(message({ message: "x".repeat(CONTACT_FORM_LIMITS.messageMax + 1) }))).toEqual(
      { status: 400, paths: ["message"] },
    );
    // A phone alone, to be called back on.
    const byPhone = message({
      email: undefined,
      phone: "(03) 9876 5432",
      preferredContact: "phone",
    });
    expect((await ask(byPhone)).status).toBe(200);
    const email = sent.find((m) => m.text.includes(byPhone.name));
    expect(email?.replyTo).toBeUndefined();
    expect(email?.text).toContain("Reply by: Phone");
  });

  it("needs a person's Turnstile token from a browser signed out, but not from the app", async () => {
    const { call, sent } = createTestApp({ humanCheck: turnstile });
    const missing = await call(...post(message()));
    expect(missing.status).toBe(403);
    expect(((await missing.json()) as { hint: string }).hint).toContain("Reload the page");
    expect((await call(...post(message(), { token: "bot" }))).status).toBe(403);
    expect(sent).toHaveLength(0);
    // The app sends no Origin: the limits are what hold it.
    expect((await call(...post(message(), { website: false }))).status).toBe(200);
    expect(sent).toHaveLength(1);
  });

  it("sends a signed-in account's without a token, saying whose it is", async () => {
    const app = createTestApp({ humanCheck: turnstile });
    const person = await app.person("Writer", { kind: "salon" });
    const body = message({ subject: "volume_pricing", email: person.email });
    const res = await person.api("POST", "/v1/contact", body);
    expect(res.status).toBe(200);
    const email = app.sent.find((m) => m.text.includes(body.name));
    expect(email?.subject).toContain("Volume pricing");
    expect(email?.text).toMatch(/Account: Salon account usr_\w+ \(writer-/);
  });

  it("sends only so many from one sender, from anywhere", async () => {
    const { call, sent } = createTestApp();
    const email = `limited-${unique()}@example.test`;
    for (let i = 0; i < CONTACT_FORM_LIMITS.perSenderPerHour; i++) {
      expect((await call(...post(message({ email })))).status).toBe(200);
    }
    const over = await call(...post(message({ email })));
    expect(over.status).toBe(429);
    expect(((await over.json()) as { hint: string }).hint).toContain(BRAND.supportEmail);
    expect(sent).toHaveLength(CONTACT_FORM_LIMITS.perSenderPerHour);
    // Someone else isn't held up by it.
    expect((await call(...post(message()))).status).toBe(200);
  });

  it("sends only so many from one IP address, whoever they say they are", async () => {
    const { call } = createTestApp();
    const ip = randomIp();
    for (let i = 0; i < CONTACT_FORM_LIMITS.perIpPerHour; i++) {
      expect((await call(...post(message(), { ip }))).status).toBe(200);
    }
    expect((await call(...post(message(), { ip }))).status).toBe(429);
  });

  it("caps a signed-in account however many addresses it gives", async () => {
    const app = createTestApp();
    const person = await app.person("Chatty");
    for (let i = 0; i < CONTACT_FORM_LIMITS.perSenderPerHour; i++) {
      expect((await person.api("POST", "/v1/contact", message())).status).toBe(200);
    }
    expect((await person.api("POST", "/v1/contact", message())).status).toBe(429);
  });

  it("checks without sending or counting on a dry run", async () => {
    const { call, sent } = createTestApp({ humanCheck: turnstile });
    const email = `dry-${unique()}@example.test`;
    for (let i = 0; i <= CONTACT_FORM_LIMITS.perSenderPerHour; i++) {
      const res = await call(...post(message({ email }), { token: "good", dryRun: true }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ sent: false });
    }
    expect(sent).toHaveLength(0);
    expect((await call(...post(message({ email }), { token: "good" }))).status).toBe(200);
    expect((await call(...post(message({ email: "not an email" }), { dryRun: true }))).status).toBe(
      400,
    );
  });

  it("says so when the email can't be sent", async () => {
    const { call } = createTestApp({ emailFails: true });
    const res = await call(...post(message()));
    expect(res.status).toBe(502);
    expect(((await res.json()) as { hint: string }).hint).toContain(BRAND.supportEmail);
  });
});
