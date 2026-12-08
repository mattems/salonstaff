/**
 * Sign in, or sign up on first use (D-02). Job seekers use a code to their mobile only (D-41);
 * `?as=employer` is the salon sign-in, with Google, Apple and codes by email or SMS. Locally, a
 * dev login for the demo accounts. `?next=` is where to go afterwards.
 */
import { BRAND, MOBILE_HINT, MOBILE_ONLY_MESSAGE, normaliseMobile } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@salonstaff/ui/components/card";
import { Separator } from "@salonstaff/ui/components/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@salonstaff/ui/components/tabs";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import {
  FormError,
  FormMessage,
  parse,
  SubmitButton,
  TextField,
  useAction,
} from "@/components/form";
import { HumanCheck, useHumanToken } from "@/components/human-check";
import { Notice, Page } from "@/components/page";
import { ApiProblem, authCall, errorMessage } from "@/lib/api";
import { isLocalApi } from "@/lib/environment";
import { privatePage } from "@/lib/seo";
import { currentUser, forgetMe, landingAfterSignIn, safeNext } from "@/lib/session";
import { humanHeaders } from "@/lib/turnstile";

interface SignInSearch {
  next?: string | undefined;
  as?: "employer" | undefined;
  error?: string | undefined;
}

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    next: safeNext(search.next),
    as: search.as === "employer" ? "employer" : undefined,
    error: typeof search.error === "string" ? search.error.slice(0, 100) : undefined,
  }),
  beforeLoad: ({ context, search }) => {
    if (context.me)
      throw redirect({ href: landingAfterSignIn(context.me, search.next, search.as) });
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
  return "That sign-in didn't work. Try again, or use an email or mobile code.";
}

/** Signs in and goes on: to `to` if given, otherwise where `landingAfterSignIn` says. */
function useFinishSignIn() {
  const navigate = useNavigate();
  const router = useRouter();
  const { next, as } = Route.useSearch();
  return async (to?: string) => {
    forgetMe();
    const me = await currentUser();
    if (!me) throw new FormError("Signed in, but the session didn't stick. Try again.");
    await navigate({ href: to ?? landingAfterSignIn(me, next, as) });
    await router.invalidate();
  };
}

function SignIn() {
  const { as, next, error } = Route.useSearch();
  const { local } = Route.useLoaderData();
  const salon = as === "employer";
  // "Lost your number?" (D-41): a code to their email instead.
  const [lost, setLost] = useState(false);
  return (
    <Page width="narrow">
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">
            {salon ? "Salon sign in" : lost ? "Lost your number?" : `Sign in to ${BRAND.name}`}
          </CardTitle>
          <p className="text-muted-foreground text-sm">
            {salon
              ? "For salon owners and their teams. New here? Signing in creates your account. There are no passwords."
              : lost
                ? "Sign in with a code to the email on your account. We'll take your old mobile off it and sign it out everywhere else; then add your new one to keep looking for work."
                : "Job seekers sign in with their mobile. New here? We'll text you a code and make your account."}
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <HumanCheck>
            {error && <Notice tone="destructive">{providerError(error)}</Notice>}
            {salon ? (
              <>
                <SocialButtons />
                <div className="flex items-center gap-3 text-muted-foreground text-xs">
                  <Separator className="flex-1" />
                  or get a code
                  <Separator className="flex-1" />
                </div>
                <Tabs defaultValue="email">
                  <TabsList className="w-full">
                    <TabsTrigger value="email">Email</TabsTrigger>
                    <TabsTrigger value="mobile">Mobile</TabsTrigger>
                  </TabsList>
                  <TabsContent value="email" className="pt-4">
                    <CodeSignIn channel="email" />
                  </TabsContent>
                  <TabsContent value="mobile" className="pt-4">
                    <CodeSignIn channel="mobile" />
                  </TabsContent>
                </Tabs>
              </>
            ) : lost ? (
              <>
                <CodeSignIn channel="email" recover />
                <p className="text-center text-sm">
                  <Button
                    type="button"
                    variant="link"
                    className="px-0"
                    onClick={() => setLost(false)}
                  >
                    Sign in with your mobile
                  </Button>
                </p>
              </>
            ) : (
              // Job seekers: their mobile only (D-41).
              <>
                <CodeSignIn channel="mobile" />
                <p className="text-center text-sm">
                  <Button
                    type="button"
                    variant="link"
                    className="px-0"
                    onClick={() => setLost(true)}
                  >
                    Lost your number?
                  </Button>
                </p>
              </>
            )}
            <p className="text-center text-sm">
              {salon ? (
                <>
                  Looking for work?{" "}
                  <Link to="/sign-in" search={{ next }} className="underline">
                    Sign in with your mobile
                  </Link>
                </>
              ) : (
                <>
                  Hiring for a salon?{" "}
                  <Link to="/sign-in" search={{ as: "employer", next }} className="underline">
                    Salon sign in
                  </Link>
                </>
              )}
            </p>
            {local && <DevLogin />}
            <p className="text-center text-muted-foreground text-xs">
              By signing in you agree to our{" "}
              <Link to="/terms" className="underline">
                terms of use
              </Link>{" "}
              and{" "}
              <Link to="/privacy" className="underline">
                privacy policy
              </Link>
              .
            </p>
          </HumanCheck>
        </CardContent>
      </Card>
    </Page>
  );
}

function SocialButtons() {
  const { next, as } = Route.useSearch();
  const human = useHumanToken();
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
        humanHeaders(await human()),
      );
      if (!result.url) throw new Error("No address to sign in at");
      window.location.href = result.url;
    } catch (error) {
      setPending(null);
      setMessage(
        error instanceof ApiProblem && (error.status === 404 || error.code === "PROVIDER_NOT_FOUND")
          ? `${label} sign-in isn't set up yet. Use an email or mobile code.`
          : errorMessage(error),
      );
    }
  }
  return (
    <div className="grid gap-2">
      <Button
        variant="outline"
        disabled={pending !== null}
        onClick={() => start("google", "Google")}
      >
        Continue with Google
      </Button>
      <Button variant="outline" disabled={pending !== null} onClick={() => start("apple", "Apple")}>
        Continue with Apple
      </Button>
      <FormMessage message={message} />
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
  const human = useHumanToken();

  async function sendCode(to: string) {
    const headers = humanHeaders(await human());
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
        className="space-y-3"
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
          <TextField
            label="Email"
            name="to"
            type="email"
            autoComplete="email"
            required
            error={send.errors.email}
          />
        ) : (
          <TextField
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
        <FormMessage message={send.message} />
        <SubmitButton pending={send.pending} className="w-full">
          Send me a code
        </SubmitButton>
      </form>
    );
  }

  return (
    <form
      className="space-y-3"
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
      <p className="text-sm">
        We sent a 6-digit code to <strong>{sentTo}</strong>. It lasts 10 minutes.
      </p>
      <TextField
        label="Code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        autoFocus
        error={verify.errors.code}
      />
      <FormMessage message={verify.message} />
      <SubmitButton pending={verify.pending} className="w-full">
        Sign in
      </SubmitButton>
      <div className="flex justify-between text-sm">
        <Button type="button" variant="link" className="px-0" onClick={() => setSentTo(null)}>
          {channel === "email" ? "Use a different email" : "Use a different number"}
        </Button>
        <Button
          type="button"
          variant="link"
          className="px-0"
          disabled={send.pending}
          onClick={() => send.run(() => sendCode(sentTo))}
        >
          Send a new code
        </Button>
      </div>
    </form>
  );
}

/** Local only: the seeded demo accounts, without a code. */
function DevLogin() {
  const finish = useFinishSignIn();
  const action = useAction();
  const login = (role: "seeker" | "employer") =>
    action.run(async () => {
      await authCall("dev-login", { role });
      await finish();
    });
  return (
    <div className="space-y-2 rounded-lg border border-dashed p-3">
      <p className="font-medium text-sm">Dev login (local only)</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={action.pending}
          onClick={() => login("seeker")}
        >
          Demo job seeker
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={action.pending}
          onClick={() => login("employer")}
        >
          Demo salon owner
        </Button>
      </div>
      <FormMessage message={action.message} />
    </div>
  );
}
