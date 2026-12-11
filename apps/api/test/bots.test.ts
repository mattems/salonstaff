/** Keeping bots out (D-41): Turnstile, the line-type lookup, and the limits on codes and sign-ups. */
import { LIMITS } from "@salonstaff/shared";
import { describe, expect, it } from "vitest";
import type { LineTypeLookup } from "../src/lib/line-type";
import type { HumanCheck } from "../src/lib/turnstile";
import { addMobile, randomMobile, smsTo } from "./fixtures";
import { APP_ORIGIN, codeFor, createTestApp } from "./helpers";

/** Turnstile's stand-in: "good" is a person, anything else isn't. */
const turnstile: HumanCheck = { verify: async (token) => token === "good" };

const randomIp = () => `10.${Array.from(crypto.getRandomValues(new Uint8Array(3))).join(".")}`;

/** A POST as the website (an Origin) or as the app (none), from one IP address. */
function post(
  body: unknown,
  options: { website?: boolean; token?: string; ip?: string; cookie?: string } = {},
) {
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(options.website === false ? {} : { Origin: APP_ORIGIN }),
      ...(options.token ? { "X-Turnstile-Token": options.token } : {}),
      ...(options.ip ? { "CF-Connecting-IP": options.ip } : {}),
      ...(options.cookie ? { Cookie: options.cookie } : {}),
    },
    body: JSON.stringify(body),
  };
}

describe("Turnstile on the website (D-41)", () => {
  it("sends a code only with a person's token, and the app without one", async () => {
    const { call, sent } = createTestApp({ humanCheck: turnstile });
    const phoneNumber = randomMobile();
    const ask = (options: Parameters<typeof post>[1]) =>
      call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, options));

    const missing = await ask({});
    expect(missing.status).toBe(403);
    expect(((await missing.json()) as { hint: string }).hint).toContain("Reload the page");
    expect((await ask({ token: "bot" })).status).toBe(403);
    expect(sent.filter((m) => m.to === smsTo(phoneNumber))).toHaveLength(0);
    expect((await ask({ token: "good" })).status).toBe(200);
    // The app sends no Origin: App Attest and Play Integrity will vouch for it instead.
    expect((await ask({ website: false })).status).toBe(200);

    const email = `human-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const emailed = (token?: string) =>
      call(
        "/v1/auth/email-otp/send-verification-otp",
        post({ email, type: "sign-in" }, token ? { token } : {}),
      );
    expect((await emailed()).status).toBe(403);
    expect((await emailed("good")).status).toBe(200);
  });

  it("asks for it before a Google or Apple sign-in, but not from a signed-in account", async () => {
    const app = createTestApp({ humanCheck: turnstile });
    const social = await app.call(
      "/v1/auth/sign-in/social",
      post({ provider: "google", callbackURL: `${APP_ORIGIN}/sign-in` }),
    );
    expect(social.status).toBe(403);
    const withToken = await app.call(
      "/v1/auth/sign-in/social",
      post({ provider: "google", callbackURL: `${APP_ORIGIN}/sign-in` }, { token: "good" }),
    );
    expect(withToken.status).not.toBe(403);

    // Adding or changing an email or mobile: capped per account instead (D-56).
    const person = await app.person("Human");
    const email = await person.api("POST", "/v1/me/email", {
      email: `new-${crypto.randomUUID().slice(0, 8)}@example.test`,
    });
    expect(email.status).toBe(200);
    const mobile = await person.api("POST", "/v1/me/mobile", { phoneNumber: randomMobile() });
    expect(mobile.status).toBe(200);
  });
});

describe("the line-type lookup (D-41)", () => {
  function lookup(type: string | null) {
    const asked: string[] = [];
    const lineType: LineTypeLookup = {
      typeOf: async (number) => {
        asked.push(number);
        return type;
      },
    };
    return { lineType, asked };
  }

  it("refuses a VoIP number that isn't on an account, and lets a mobile through", async () => {
    const voip = lookup("nonFixedVoip");
    const refusing = createTestApp({ lineType: voip.lineType });
    const phoneNumber = randomMobile();
    const refused = await refusing.call("/v1/auth/phone-number/send-otp", post({ phoneNumber }));
    expect(refused.status).toBe(400);
    const body = (await refused.json()) as { errors: { path: string }[] };
    expect(body.errors[0]?.path).toBe("phoneNumber");
    expect(refusing.sent.filter((m) => m.to === smsTo(phoneNumber))).toHaveLength(0);

    const mobile = lookup("mobile");
    const allowing = createTestApp({ lineType: mobile.lineType });
    const fine = await allowing.call("/v1/auth/phone-number/send-otp", post({ phoneNumber }));
    expect(fine.status).toBe(200);
    expect(mobile.asked).toEqual([phoneNumber]);
  });

  it("doesn't look up a number an account already has, and checks a new one on the account page", async () => {
    const { lineType, asked } = lookup("nonFixedVoip");
    const app = createTestApp({ lineType });
    // Made without the lookup, as an account from before it.
    const plain = createTestApp();
    const known = await addMobile(plain, await plain.person("Known"));
    const again = await app.call("/v1/auth/phone-number/send-otp", post({ phoneNumber: known }));
    expect(again.status).toBe(200);
    expect(asked).toEqual([]);

    const person = await app.person("Changer");
    const changed = await person.api<{ errors: { path: string }[] }>("POST", "/v1/me/mobile", {
      phoneNumber: randomMobile(),
    });
    expect(changed.status).toBe(400);
    expect(changed.body.errors[0]?.path).toBe("phoneNumber");
  });

  it("lets the code go if the lookup itself fails", async () => {
    const app = createTestApp({
      lineType: {
        typeOf: async () => {
          throw new Error("Twilio is down");
        },
      },
    });
    const sent = await app.call(
      "/v1/auth/phone-number/send-otp",
      post({ phoneNumber: randomMobile() }),
    );
    expect(sent.status).toBe(200);
  });
});

describe("tighter limits (D-41)", () => {
  it("texts one mobile only a few codes an hour, from anywhere", async () => {
    const { call, sent } = createTestApp();
    const phoneNumber = randomMobile();
    const ask = () =>
      call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, { ip: randomIp() }));
    for (let i = 0; i < LIMITS.otpMobilePerHour; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
    expect(sent.filter((m) => m.to === smsTo(phoneNumber))).toHaveLength(LIMITS.otpMobilePerHour);
  });

  it("caps the codes one IP address sends, to anyone", async () => {
    const { call } = createTestApp();
    const ip = randomIp();
    const ask = () =>
      call(
        "/v1/auth/email-otp/send-verification-otp",
        post(
          { email: `ip-${crypto.randomUUID().slice(0, 8)}@example.test`, type: "sign-in" },
          { ip },
        ),
      );
    for (let i = 0; i < LIMITS.otpSendsPerIpPerHour; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
  });

  it("caps the codes one account asks for to change its email or mobile, both together (D-56)", async () => {
    const app = createTestApp();
    const person = await app.person("Capped");
    const newEmail = () => `cap-${crypto.randomUUID().slice(0, 8)}@example.test`;
    // Each to a new address, so only the account is the same.
    const ask = (i: number) =>
      i % 2 === 0
        ? person.api("POST", "/v1/me/email", { email: newEmail() })
        : person.api("POST", "/v1/me/mobile", { phoneNumber: randomMobile() });
    for (let i = 0; i < LIMITS.accountCodesPerHour; i++) expect((await ask(i)).status).toBe(200);
    const over = await person.api<{ hint: string }>("POST", "/v1/me/email", { email: newEmail() });
    expect(over.status).toBe(429);
    expect(over.body.hint).toContain("an account can ask for");
    // Another account isn't held up by it.
    const other = await app.person("Uncapped");
    expect((await other.api("POST", "/v1/me/email", { email: newEmail() })).status).toBe(200);
  });

  it("makes only so many new accounts from one IP address", async () => {
    const { call, sent } = createTestApp();
    const ip = randomIp();
    async function signUp() {
      const phoneNumber = randomMobile();
      expect(
        (await call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, { ip }))).status,
      ).toBe(200);
      const code = codeFor(sent, smsTo(phoneNumber));
      return call("/v1/auth/phone-number/verify", post({ phoneNumber, code }, { ip }));
    }
    for (let i = 0; i < LIMITS.newAccountsPerIpPerHour; i++)
      expect((await signUp()).status).toBe(200);
    const over = await signUp();
    expect(over.status).toBe(429);
    // From another address, fine.
    const phoneNumber = randomMobile();
    const other = randomIp();
    await call("/v1/auth/phone-number/send-otp", post({ phoneNumber }, { ip: other }));
    const elsewhere = await call(
      "/v1/auth/phone-number/verify",
      post({ phoneNumber, code: codeFor(sent, smsTo(phoneNumber)) }, { ip: other }),
    );
    expect(elsewhere.status).toBe(200);
  }, 30_000);
});
