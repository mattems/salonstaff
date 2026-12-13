/**
 * Sign in, or sign up on first use (D-02), in the style guide (D-63, D-67). Two kinds of account
 * (D-61), so it asks first which, with the home page's two tiles (as the app's front door asks),
 * unless the link says: `?as=seeker` is the job seeker's, which offers the app first and still
 * signs them in here with a code to their mobile; `?as=employer` is the salon's, with Google,
 * Apple or a code by email. The way in decides the kind, and the same person may have one of each.
 * Locally, a dev login for the demo accounts. `?next=` is where to go afterwards.
 */
import { BRAND, MOBILE_HINT, MOBILE_ONLY_MESSAGE, normaliseMobile } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { z } from "zod";
import { BrandError, BrandField, BrandOr } from "@/components/brand/field";
import { Overline, SoftTile } from "@/components/brand/parts";
import { pill } from "@/components/brand/pill";
import { StoreBadges } from "@/components/brand/store-badges";
import { FormError, parse, useAction } from "@/components/form";
import { useHumanCheck } from "@/components/human-check";
import { useWrongKind } from "@/components/wrong-kind";
import { ApiProblem, authCall, errorMessage } from "@/lib/api";
import { isLocalApi } from "@/lib/environment";
import { privatePage } from "@/lib/seo";
import {
  currentUser,
  forgetMe,
  landingAfterSignIn,
  type Me,
  type SignInAs,
  safeNext,
} from "@/lib/session";
import { humanHeaders } from "@/lib/turnstile";

interface SignInSearch {
  next?: string | undefined;
  as?: SignInAs | undefined;
  error?: string | undefined;
}

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    next: safeNext(search.next),
    as: search.as === "employer" || search.as === "seeker" ? search.as : undefined,
    error: typeof search.error === "string" ? search.error.slice(0, 100) : undefined,
  }),
  // Signed in already: on, unless this is the other kind's sign-in (which says so).
  beforeLoad: ({ context, search }) => {
    if (!context.me) return;
    const kind = search.as === "employer" ? "salon" : search.as === "seeker" ? "seeker" : null;
    if (!kind || context.me.kind === kind)
      throw redirect({ href: landingAfterSignIn(context.me, search.next) });
  },
  loader: async () => ({ local: await isLocalApi() }),
  head: () => privatePage("Sign in"),
  component: SignIn,
});

/** Better Auth's error codes after a Google or Apple sign-in, in words. */
function providerError(code: string): string {
  if (code.toLowerCase().includes("mobile_only")) return MOBILE_ONLY_MESSAGE;
  if (code === "ACCOUNT_SUSPENDED" || code.toLowerCase().includes("suspend")) {
    return `This account has been suspended. Contact ${BRAND.supportEmail} if you think this is a mistake.`;
  }
  return "That sign-in didn't work. Try again, or use a code by email.";
}

/** Signs in and goes on: to `to` if given, otherwise where `landingAfterSignIn` says. */
function useFinishSignIn() {
  const navigate = useNavigate();
  const router = useRouter();
  const { next } = Route.useSearch();
  return async (to?: string) => {
    forgetMe();
    const me = await currentUser();
    if (!me) throw new FormError("Signed in, but the session didn't stick. Try again.");
    await navigate({ href: to ?? landingAfterSignIn(me, next) });
    await router.invalidate();
  };
}

/** The sign-in page for one kind of account, with `?next=` kept. */
function signInHref(as: SignInAs, next: string | undefined) {
  const params = new URLSearchParams({ as });
  if (next) params.set("next", next);
  return `/sign-in?${params}`;
}

const textLink = "font-semibold text-teal hover:text-[#173c43]";

function SignIn() {
  const { as, next, error } = Route.useSearch();
  const { me } = Route.useRouteContext();
  // "Lost your number?" (D-41): a code to their email instead.
  const [lost, setLost] = useState(false);

  if (!as) {
    return (
      <section className="mx-auto w-full max-w-[960px] px-6 pt-6 pb-14 sm:pt-14 sm:pb-20">
        <Overline>Sign in</Overline>
        <h1 className="mt-3 font-display text-[46px] leading-none tracking-[-1px] sm:text-[60px]">
          Welcome to {BRAND.name}
        </h1>
        <p className="mt-4 max-w-[560px] text-[17px] text-stone-600 leading-normal sm:text-[18px]">
          Job seekers and salons have separate accounts. Which are you? New here? Signing in makes
          yours.
        </p>
        {/* A grid, not the home page's row: stacked on a phone, both fit on the screen. */}
        <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-4">
          <SoftTile
            tone="rose"
            title="Looking for work"
            action="Continue"
            href={signInHref("seeker", next)}
          >
            Find salon jobs near you and apply in a tap.
          </SoftTile>
          <SoftTile
            tone="sage"
            title="Hiring for a salon"
            action="Continue"
            href={signInHref("employer", next)}
          >
            Post jobs and meet stylists, barbers and therapists.
          </SoftTile>
        </div>
        <Footnotes className="mt-8" />
      </section>
    );
  }

  const salon = as === "employer";
  // Signed in as the other kind: the accounts are separate (D-61).
  const body = me ? (
    <WrongKindCard
      me={me}
      what={salon ? "Salon sign in" : "Looking for work"}
      here={next ?? (salon ? "/employer" : "/jobs")}
    />
  ) : salon ? (
    <Sheet>
      {error && <BrandError message={providerError(error)} />}
      <SocialButtons />
      <BrandOr>or get a code by email</BrandOr>
      <CodeSignIn channel="email" />
    </Sheet>
  ) : lost ? (
    <Sheet>
      <CodeSignIn channel="email" recover />
      <TextButton onClick={() => setLost(false)}>Sign in with your mobile</TextButton>
    </Sheet>
  ) : (
    <>
      <StoreBadges className="justify-center" />
      <Sheet title="Or sign in on the website">
        <p className="-mt-2 text-[15px] text-stone-600 leading-normal">
          With your mobile. New here? We'll text you a code and make your account.
        </p>
        <CodeSignIn channel="mobile" />
        <TextButton onClick={() => setLost(true)}>Lost your number?</TextButton>
      </Sheet>
    </>
  );

  return (
    <section className="mx-auto w-full max-w-[560px] px-6 pt-6 pb-14 sm:pt-14 sm:pb-20">
      <Overline>{salon ? "For salons" : "Looking for work"}</Overline>
      <h1 className="mt-3 font-display text-[46px] leading-none tracking-[-1px] sm:text-[60px]">
        {salon ? "Salon sign in" : lost ? "Lost your number?" : `Get the ${BRAND.name} app`}
      </h1>
      <p className="mt-4 text-[17px] text-stone-600 leading-normal sm:text-[18px]">
        {salon
          ? "For salon owners and their teams. New here? Signing in makes your account. There are no passwords."
          : lost
            ? "Sign in with a code to the email on your account. We'll take your old mobile off it and sign it out everywhere else; then add your new one to keep looking for work."
            : "Find salon jobs near you, apply in a tap and hear back from salons, all on your phone."}
      </p>
      <div className="mt-7 grid gap-4">{body}</div>
      <p className="mt-6 text-center text-[15px] text-stone-600">
        {salon ? "Looking for work? " : "Hiring for a salon? "}
        <Link
          to="/sign-in"
          search={{ as: salon ? "seeker" : "employer", next }}
          className={textLink}
        >
          {salon ? "Job seekers start here" : "Salon sign in"}
        </Link>
      </p>
      <Footnotes className="mt-6" />
    </section>
  );
}

/** A white sheet on the bone ground, for a form (as the apply card is, D-63). */
function Sheet({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 rounded-3xl border border-hairline bg-white p-5 sm:p-6">
      {title && <h2 className="font-bold text-lg leading-6">{title}</h2>}
      {children}
    </div>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(textLink, "justify-self-center text-[15px]")}
    >
      {children}
    </button>
  );
}

/** Signed in as the other kind (D-61): what this page is for, and signing out to use it. */
function WrongKindCard({ me, what, here }: { me: Me; what: string; here: string }) {
  const wrong = useWrongKind(me, what, here);
  return (
    <Sheet>
      <div>
        <p className="font-semibold">{wrong.title}</p>
        <p className="mt-1 text-[15px] text-stone-600 leading-normal">{wrong.body}</p>
      </div>
      <button
        type="button"
        onClick={wrong.switchAccount}
        className={cn(pill("light", "outline", "md"), "w-full")}
      >
        {wrong.action}
      </button>
    </Sheet>
  );
}

/** The terms, and locally the dev login. */
function Footnotes({ className }: { className?: string }) {
  const { local } = Route.useLoaderData();
  return (
    <div className={cn("grid gap-6", className)}>
      {local && <DevLogin />}
      <p className="text-center text-[13px] text-stone-500">
        By signing in you agree to our{" "}
        <Link to="/terms" className="underline underline-offset-2 hover:text-stone-900">
          terms of use
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="underline underline-offset-2 hover:text-stone-900">
          privacy policy
        </Link>
        .
      </p>
    </div>
  );
}

function SocialButtons() {
  const { next, as } = Route.useSearch();
  const human = useHumanCheck();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function start(provider: "google" | "apple", label: string) {
    setPending(provider);
    setMessage(null);
    const back = new URL("/sign-in", window.location.origin);
    if (next) back.searchParams.set("next", next);
    if (as) back.searchParams.set("as", as);
    try {
      const result = await authCall<{ url?: string }>(
        "sign-in/social",
        { provider, callbackURL: back.toString(), errorCallbackURL: back.toString() },
        humanHeaders(await human.token()),
      );
      if (!result.url) throw new Error("No address to sign in at");
      window.location.href = result.url;
    } catch (error) {
      setPending(null);
      setMessage(
        error instanceof ApiProblem && (error.status === 404 || error.code === "PROVIDER_NOT_FOUND")
          ? `${label} sign-in isn't set up yet. Use a code by email.`
          : errorMessage(error),
      );
    }
  }
  return (
    <div className="grid gap-3">
      <button
        type="button"
        className={cn(pill("light", "soft", "md"), "w-full")}
        disabled={pending !== null}
        onClick={() => start("google", "Google")}
      >
        {pending === "google" ? "Opening Google…" : "Continue with Google"}
      </button>
      <button
        type="button"
        className={cn(pill("light", "soft", "md"), "w-full")}
        disabled={pending !== null}
        onClick={() => start("apple", "Apple")}
      >
        {pending === "apple" ? "Opening Apple…" : "Continue with Apple"}
      </button>
      {human.box}
      <BrandError message={message} />
    </div>
  );
}

const emailSchema = z.object({ email: z.email("Enter a valid email").trim().toLowerCase() });
const mobileSchema = z.object({
  phone: z
    .string()
    .transform((value) => normaliseMobile(value) ?? "")
    .pipe(z.string().min(1, MOBILE_HINT)),
});
const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

/**
 * Two steps: send a code to an email or mobile, then enter it. With `recover`, an email code for
 * "Lost your number?" (`/v1/auth/recover`, D-41), then on to add a mobile.
 */
function CodeSignIn({ channel, recover }: { channel: "email" | "mobile"; recover?: boolean }) {
  const finish = useFinishSignIn();
  const send = useAction();
  const verify = useAction();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const human = useHumanCheck();

  async function sendCode(to: string) {
    const headers = humanHeaders(await human.token());
    if (channel === "email") {
      await authCall("email-otp/send-verification-otp", { email: to, type: "sign-in" }, headers);
    } else {
      await authCall("phone-number/send-otp", { phoneNumber: to }, headers);
    }
    setSentTo(to);
  }

  if (!sentTo) {
    return (
      <form
        className="grid gap-4"
        noValidate
        onSubmit={send.submit(async (form) => {
          const value = String(form.get("to") ?? "");
          const to =
            channel === "email"
              ? parse(emailSchema, { email: value }).email
              : parse(mobileSchema, { phone: value }).phone;
          await sendCode(to);
        })}
      >
        {channel === "email" ? (
          <BrandField
            label="Email"
            name="to"
            type="email"
            autoComplete="email"
            required
            error={send.errors.email}
          />
        ) : (
          <BrandField
            label="Mobile"
            name="to"
            type="tel"
            autoComplete="tel"
            placeholder="04xx xxx xxx"
            required
            hint="Australian, or a New Zealand one starting +64."
            error={send.errors.phone}
          />
        )}
        <BrandError message={send.message} />
        {human.box}
        <button
          type="submit"
          disabled={send.pending}
          className={cn(pill("light", "solid", "lg"), "w-full")}
        >
          {send.pending ? "Sending…" : channel === "email" ? "Email me a code" : "Text me a code"}
        </button>
      </form>
    );
  }

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={verify.submit(async (form) => {
        const { code } = parse(codeSchema, { code: String(form.get("code") ?? "") });
        if (recover) {
          await authCall("recover", { email: sentTo, otp: code });
          return finish("/account/security");
        }
        if (channel === "email") {
          await authCall("sign-in/email-otp", { email: sentTo, otp: code });
        } else {
          await authCall("phone-number/verify", { phoneNumber: sentTo, code });
        }
        await finish();
      })}
    >
      <p className="text-[15px] leading-normal">
        We sent a 6-digit code to <strong className="font-semibold">{sentTo}</strong>. It lasts 10
        minutes.
      </p>
      <BrandField
        label="Code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        autoFocus
        error={verify.errors.code}
      />
      <BrandError message={verify.message} />
      {/* For "Send a new code": a new code is a new check. */}
      {human.box}
      <BrandError message={send.message} />
      <button
        type="submit"
        disabled={verify.pending}
        className={cn(pill("light", "solid", "lg"), "w-full")}
      >
        {verify.pending ? "Signing in…" : "Sign in"}
      </button>
      <div className="flex justify-between gap-4 text-[15px]">
        <button type="button" className={textLink} onClick={() => setSentTo(null)}>
          {channel === "email" ? "Use a different email" : "Use a different number"}
        </button>
        <button
          type="button"
          className={textLink}
          disabled={send.pending}
          onClick={() => send.run(() => sendCode(sentTo))}
        >
          Send a new code
        </button>
      </div>
    </form>
  );
}

/** Local only: the seeded demo accounts, without a code. */
function DevLogin() {
  const finish = useFinishSignIn();
  const action = useAction();
  const login = (kind: "seeker" | "salon") =>
    action.run(async () => {
      await authCall("dev-login", { kind });
      await finish();
    });
  return (
    <div className="grid gap-3 rounded-2xl border border-hairline border-dashed p-4">
      <p className="font-semibold text-sm">Dev login (local only)</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={pill("light", "soft", "sm")}
          disabled={action.pending}
          onClick={() => login("seeker")}
        >
          Demo job seeker
        </button>
        <button
          type="button"
          className={pill("light", "soft", "sm")}
          disabled={action.pending}
          onClick={() => login("salon")}
        >
          Demo salon owner
        </button>
      </div>
      <BrandError message={action.message} />
    </div>
  );
}
