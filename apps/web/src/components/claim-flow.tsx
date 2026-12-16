/**
 * Claiming a listed salon (D-04, D-22): the ABN must match, then the claimant types a code sent
 * to the listing's own email or mobile, or staff check it. Codes only ever go to details already
 * on the listing, shown masked; the claimant types the email or number in full (D-36). The business
 * is told who asked by the account's own name. On a salon that already has owners, one of them
 * says yes (D-62). Used by the add-a-salon wizard, plain, and a listed salon's claim page, in the
 * brand (D-71): each piece takes the look of the page it's on.
 */
import { Button } from "@salonstaff/ui/components/button";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@salonstaff/ui/components/dialog";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import { Skeleton } from "@salonstaff/ui/components/skeleton";
import { Spinner } from "@salonstaff/ui/components/spinner";
import { cn } from "@salonstaff/ui/lib/utils";
import { Link, useRouter } from "@tanstack/react-router";
import {
  MailIcon,
  MessageSquareIcon,
  PhoneCallIcon,
  ShieldCheckIcon,
  UserCheckIcon,
} from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useState,
} from "react";
import { toast } from "sonner";
import { api, errorMessage, orNull, type Schemas, unwrap } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useBrandFrame } from "@/lib/frames";
import { rememberedBusiness } from "@/lib/salon-area";
import { forgetMe, type Me } from "@/lib/session";
import { BRAND_DIALOG_DESCRIPTION, BRAND_DIALOG_TITLE, BrandDialogContent } from "./brand/dialog";
import { BrandCheckbox, BrandError, BrandField, BrandNotice } from "./brand/field";
import { pill } from "./brand/pill";
import { FormError, FormMessage, formText, SubmitButton, TextField, useAction } from "./form";
import { Notice } from "./page";

type Claim = Schemas["Claim"];
type Options = Schemas["ClaimOptions"];
type Method = Options["methods"][number]["method"];
export type ClaimedSalon = Schemas["MySalon"];

interface StartBody {
  abn?: string;
  /** Only when the account has no name or phone of its own (D-36). */
  contactName?: string;
  phone?: string;
  /** The listing's email, typed in full, for a code by email. */
  email?: string;
  /** The listing's number, typed in full, for a code by text or call. */
  listingPhone?: string;
  /** The business it joins (D-76): one of theirs, or `new`. */
  businessId?: string;
  method: Method;
}

// The pieces in either look: the brand's on the claim page, shadcn's in the wizard.

function Field(props: ComponentProps<typeof TextField>) {
  return useBrandFrame() ? <BrandField {...props} /> : <TextField {...props} />;
}

/** On the claim page the flow is on a white sheet, so its notes are filled with bone. */
function Note(props: ComponentProps<typeof Notice>) {
  return useBrandFrame() ? <BrandNotice inset {...props} /> : <Notice {...props} />;
}

/** What went wrong with the whole form. */
function Problem({ message }: { message: string | null }) {
  return useBrandFrame() ? <BrandError message={message} /> : <FormMessage message={message} />;
}

/** The form's one main button. */
function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  const brand = useBrandFrame();
  if (!brand) return <SubmitButton pending={pending}>{children}</SubmitButton>;
  return (
    <button type="submit" disabled={pending} className={cn(pill("light", "solid", "lg"), "w-full")}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}

/** A small button beside or under the form: ink, an outline, or quiet. */
function Act({
  kind = "solid",
  className,
  ...button
}: { kind?: "solid" | "outline" | "quiet" } & ComponentProps<"button">) {
  const brand = useBrandFrame();
  if (brand) {
    return (
      <button
        type="button"
        className={cn(pill("light", kind === "quiet" ? "soft" : kind, "sm"), className)}
        {...button}
      />
    );
  }
  const variant = kind === "solid" ? "default" : kind === "outline" ? "outline" : "ghost";
  return <Button type="button" size="sm" variant={variant} className={className} {...button} />;
}

/** The quieter grey of a line under a heading. */
function useMuted() {
  return useBrandFrame() ? "text-stone-600" : "text-muted-foreground";
}

export function ClaimFlow({
  salonId,
  salonName,
  me,
  businessId: chosen,
  onClaimed,
}: {
  salonId: string;
  salonName: string;
  me: Me;
  /**
   * The business it joins once approved (D-76): one the claimant owns, or `new`. Left out (on the
   * listing's own claim page), the business they're working in when they own it, or the API's
   * choice: the one they own, or a new one.
   */
  businessId?: string;
  /** Once the claim is approved, with the salon as the claimant now sees it. */
  onClaimed: (salon: ClaimedSalon) => void;
}) {
  const [businessId, setBusinessId] = useState(chosen);
  const [options, setOptions] = useState<Options | null>(null);
  const [claim, setClaim] = useState<Claim | null | undefined>(undefined);
  const [lastStart, setLastStart] = useState<StartBody | null>(null);
  const [starting, setStarting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = { params: { path: { id: salonId } } };
      const [opts, mine] = await Promise.all([
        api.GET("/v1/salons/{id}/claim-options", params),
        api.GET("/v1/salons/{id}/claims/mine", params),
      ]);
      setOptions(unwrap(opts));
      setClaim(orNull(mine));
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [salonId]);

  useEffect(() => setBusinessId(chosen), [chosen]);
  // On the listing's own page: the business they're working in, when it's theirs to add to.
  useEffect(() => {
    const working = rememberedBusiness();
    if (chosen !== undefined || !working || me.salons.length === 0) return;
    void api.GET("/v1/employer/businesses").then(({ data }) => {
      if (data?.items.some((b) => b.id === working && b.role === "owner")) setBusinessId(working);
    });
  }, [chosen, me.salons.length]);

  useEffect(() => {
    void load();
  }, [load]);

  const brand = useBrandFrame();
  if (loadError) return <Note tone="destructive">{loadError}</Note>;
  if (!options || claim === undefined) {
    const bar = brand ? "animate-pulse rounded-xl bg-bone-muted" : "";
    return (
      <div className="space-y-3">
        <Skeleton className={cn("h-8 w-2/3", bar)} />
        <Skeleton className={cn("h-24 w-full", bar)} />
      </div>
    );
  }

  if (claim?.status === "approved") {
    return (
      <Note title={`${salonName} is yours`}>
        <Act className="mt-2" onClick={() => void openSalon(claim.salonId, onClaimed)}>
          Continue
        </Act>
      </Note>
    );
  }
  if (claim?.status === "pending_owners") {
    return <OwnersAsked salonName={salonName} />;
  }
  if (claim?.status === "pending_review") {
    return (
      <Note title="We're checking your claim">
        We're checking that you run {salonName}, usually within a working day, and may phone the
        business. We'll email you when it's decided.
      </Note>
    );
  }
  if (claim?.status === "pending_email" && !starting) {
    return (
      <EnterCode
        claim={claim}
        salonName={salonName}
        codeAttempts={options.codeAttempts}
        canResend={lastStart !== null}
        onResend={async () => {
          if (!lastStart) return;
          const fresh = unwrap(
            await api.POST("/v1/salons/{id}/claims", {
              params: { path: { id: salonId } },
              body: lastStart,
            }),
          );
          setClaim(fresh);
          toast.success("We've sent a new code");
        }}
        onStartAgain={() => setStarting(true)}
        onReview={async () => {
          const reviewed = unwrap(
            await api.POST("/v1/claims/{id}/review", { params: { path: { id: claim.id } } }),
          );
          setClaim(reviewed);
        }}
        onOwnersAsked={setClaim}
        onClaimed={onClaimed}
      />
    );
  }
  return (
    <div className="space-y-4">
      {claim?.status === "rejected" && claim.decisionNote !== "Started again" && (
        <Note title="Your last claim wasn't approved" tone="destructive">
          {claim.decisionNote ?? "Check the details and try again."}
        </Note>
      )}
      {options.claimed && (
        <Note title={`${salonName} is already managed on Salon Staff`}>
          Taken over the business? Claim it and its owners are asked to say yes. To join its team
          instead, ask an owner to invite you.
        </Note>
      )}
      <StartClaim
        salonId={salonId}
        salonName={salonName}
        options={options}
        me={me}
        businessId={businessId}
        onStarted={(started, body) => {
          setClaim(started);
          setLastStart(body);
          setStarting(false);
        }}
      />
    </div>
  );
}

/** A claim proven, waiting for one of the salon's owners to say yes (D-62). */
function OwnersAsked({ salonName }: { salonName: string }) {
  return (
    <Note title={`We've asked ${salonName}'s owners`}>
      {salonName} is already managed on Salon Staff, so one of its owners needs to say yes. We'll
      email you when they do. If none answers in a week, Salon Staff decide.
    </Note>
  );
}

async function openSalon(salonId: string, onClaimed: (salon: ClaimedSalon) => void) {
  forgetMe();
  const salon = unwrap(
    await api.GET("/v1/employer/salons/{salonId}", { params: { path: { salonId } } }),
  );
  onClaimed(salon);
}

const METHOD_TEXT: Record<Method, { title: string; detail: (sentTo: string | null) => string }> = {
  email: {
    title: "Email a code to the business",
    detail: (to) => `To ${to}, the email on the listing. You'll type it in full.`,
  },
  phone: {
    title: "Text a code to the salon's mobile",
    detail: (to) => `To ${to}, the mobile on the listing. You'll type it in full.`,
  },
  call: {
    title: "Call the salon's phone with a code",
    detail: (to) =>
      `We'll ring ${to}, the number on the listing, and read out a code twice. You'll type it in full; be by that phone.`,
  },
  review: {
    title: "Have Salon Staff check",
    detail: () =>
      "If you can't get to the listing's email or phone. It takes longer: we check that you run it, and may phone the business.",
  },
};

const METHOD_ICON = {
  email: MailIcon,
  phone: MessageSquareIcon,
  call: PhoneCallIcon,
  review: UserCheckIcon,
};

function StartClaim({
  salonId,
  salonName,
  options,
  me,
  businessId,
  onStarted,
}: {
  salonId: string;
  salonName: string;
  options: Options;
  me: Me;
  businessId: string | undefined;
  onStarted: (claim: Claim, body: StartBody) => void;
}) {
  const action = useAction();
  const [method, setMethod] = useState<Method>(
    options.methods.find((m) => !m.unavailable)?.method ?? "review",
  );
  const [agreed, setAgreed] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const agreeId = useId();
  const brand = useBrandFrame();
  const muted = useMuted();
  // The business is told who asked by the account's own name and phone; only what the account
  // lacks is asked for.
  const name = me.name.trim();
  return (
    <form
      className="space-y-5"
      onSubmit={action.submit(async (form) => {
        if (!agreed) throw new FormError("Tick the box to confirm you run this business.");
        const values = formText(form);
        const body: StartBody = {
          ...(values.abn ? { abn: values.abn } : {}),
          ...(name ? {} : { contactName: values.contactName ?? "" }),
          ...(me.contactPhone ? {} : { phone: values.phone ?? "" }),
          ...(method === "email" ? { email: values.email ?? "" } : {}),
          ...(method === "phone" || method === "call"
            ? { listingPhone: values.listingPhone ?? "" }
            : {}),
          ...(businessId ? { businessId } : {}),
          method,
        };
        const started = unwrap(
          await api.POST("/v1/salons/{id}/claims", { params: { path: { id: salonId } }, body }),
        );
        onStarted(started, body);
      })}
    >
      <Field
        label={method === "review" ? "The business's ABN" : "The business's ABN (optional)"}
        name="abn"
        inputMode="numeric"
        required={method === "review"}
        hint={
          method === "review"
            ? `Salon Staff checks it${options.abnOnFile ? " against the one we have for this business" : " on the Australian Business Register"}.`
            : options.abnOnFile
              ? "It must match the one we have for this business."
              : "You can add it later under Salon details."
        }
        error={action.errors.abn}
      />
      {name && (
        <p className={cn(muted, brand ? "text-[15px] leading-normal" : "text-sm")}>
          Claiming as{" "}
          <strong
            className={brand ? "font-semibold text-stone-900" : "font-medium text-foreground"}
          >
            {name}
          </strong>
          {me.contactPhone && <>, {me.contactPhone}</>}. The business is told it was you who asked.
        </p>
      )}
      {(!name || !me.contactPhone) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {!name && (
            <Field
              label="Your name"
              name="contactName"
              required
              autoComplete="name"
              hint="The business is told who asked."
              error={action.errors.contactName}
            />
          )}
          {!me.contactPhone && (
            <Field
              label="Your phone"
              name="phone"
              type="tel"
              required
              autoComplete="tel"
              hint="In case Salon Staff needs to reach you."
              error={action.errors.phone}
            />
          )}
        </div>
      )}
      <fieldset className="space-y-3">
        <legend className={cn("text-sm", brand ? "mb-2 font-semibold" : "font-medium")}>
          How should we check it's yours?
        </legend>
        {brand ? (
          <BrandMethods options={options} method={method} onChange={setMethod} />
        ) : (
          <RadioGroup
            value={method}
            onValueChange={(value) => setMethod(value as Method)}
            className="gap-2"
          >
            {options.methods.map(({ method: m, sentTo, unavailable }) => {
              const Icon = METHOD_ICON[m];
              const id = `${agreeId}-${m}`;
              return (
                <Label
                  key={m}
                  htmlFor={id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal",
                    method === m && "border-primary bg-muted/50",
                    unavailable && "cursor-not-allowed opacity-60",
                  )}
                >
                  <RadioGroupItem
                    value={m}
                    id={id}
                    disabled={Boolean(unavailable)}
                    className="mt-0.5"
                  />
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="grid gap-0.5">
                    <span className="font-medium">{METHOD_TEXT[m].title}</span>
                    <span className="text-muted-foreground text-xs">
                      {unavailable ?? METHOD_TEXT[m].detail(sentTo)}
                    </span>
                  </span>
                </Label>
              );
            })}
          </RadioGroup>
        )}
        {method === "email" && (
          <Field
            label="The business's email"
            name="email"
            type="email"
            required
            autoComplete="off"
            hint="Type the email on the listing in full. We send the code there."
            error={action.errors.email}
          />
        )}
        {(method === "phone" || method === "call") && (
          <Field
            key={method}
            label={method === "phone" ? "The salon's mobile" : "The salon's phone number"}
            name="listingPhone"
            type="tel"
            inputMode="tel"
            required
            autoComplete="off"
            hint={`Type the number on the listing in full${method === "call" ? ", with its area code" : ""}. We ${method === "phone" ? "text" : "call"} the code there.`}
            error={action.errors.listingPhone}
          />
        )}
        {options.methods.length === 1 && (
          <p className={cn(muted, brand ? "text-sm" : "text-xs")}>
            This listing has no email or phone we can send a code to, so Salon Staff checks it.
          </p>
        )}
      </fieldset>
      <div
        className={cn(
          "flex items-start gap-3",
          brand ? "rounded-2xl bg-bone-muted p-4" : "rounded-lg border bg-muted/40 p-3",
        )}
      >
        <ShieldCheckIcon
          className={cn(
            "mt-0.5 size-4 shrink-0",
            brand ? "text-stone-500" : "text-muted-foreground",
          )}
        />
        <p className={cn(muted, brand ? "text-sm leading-snug" : "text-xs")}>
          To keep salons safe, codes only go to the email and phone already on the listing, and the
          message says who asked.
        </p>
      </div>
      {/* Ticking it shows what it means first; it's ticked once they agree. */}
      {brand ? (
        <BrandCheckbox
          label="I own or manage this business, or act for it"
          checked={agreed}
          onChange={(event) => (event.target.checked ? setExplaining(true) : setAgreed(false))}
        />
      ) : (
        <div className="flex items-start gap-2">
          <Checkbox
            id={agreeId}
            checked={agreed}
            onCheckedChange={(checked) =>
              checked === true ? setExplaining(true) : setAgreed(false)
            }
            className="mt-0.5"
          />
          <Label htmlFor={agreeId} className="font-normal text-sm leading-snug">
            I own or manage this business, or act for it
          </Label>
        </div>
      )}
      <ClaimTerms
        salonName={salonName}
        open={explaining}
        onOpenChange={setExplaining}
        onAgree={() => {
          setAgreed(true);
          setExplaining(false);
        }}
      />
      <Problem message={action.message} />
      <Submit pending={action.pending}>
        {method === "review" ? "Send for checking" : "Send the code"}
      </Submit>
    </form>
  );
}

/**
 * The ways to check, in the brand: white cards with a ringed dot, an ink outline round the one
 * picked (as the contact form's choice is ink, D-66).
 */
function BrandMethods({
  options,
  method,
  onChange,
}: {
  options: Options;
  method: Method;
  onChange: (method: Method) => void;
}) {
  return (
    <div className="grid gap-2">
      {options.methods.map(({ method: m, sentTo, unavailable }) => {
        const Icon = METHOD_ICON[m];
        const picked = method === m;
        return (
          <label
            key={m}
            className={cn(
              "flex items-start gap-3 rounded-2xl border bg-white p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-teal/40",
              picked
                ? "border-stone-900 shadow-[inset_0_0_0_1px_var(--color-stone-900)]"
                : "border-hairline",
              unavailable ? "cursor-not-allowed opacity-60" : "cursor-pointer",
              !picked && !unavailable && "hover:border-stone-400",
            )}
          >
            <input
              type="radio"
              name="method"
              value={m}
              checked={picked}
              disabled={Boolean(unavailable)}
              onChange={() => onChange(m)}
              className="sr-only"
            />
            <span
              aria-hidden
              className={cn(
                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                picked ? "border-stone-900" : "border-stone-300",
              )}
            >
              {picked && <span className="size-2.5 rounded-full bg-stone-900" />}
            </span>
            <span className="grid min-w-0 gap-0.5">
              <span className="flex items-start gap-2 font-semibold leading-6">
                <Icon className="mt-1 size-4 shrink-0 text-stone-500" aria-hidden />
                {METHOD_TEXT[m].title}
              </span>
              <span className="text-sm text-stone-600 leading-snug">
                {unavailable ?? METHOD_TEXT[m].detail(sentTo)}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** What ticking "I own or manage this business" agrees to, shown as it's ticked. */
function ClaimTerms({
  salonName,
  open,
  onOpenChange,
  onAgree,
}: {
  salonName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAgree: () => void;
}) {
  const brand = useBrandFrame();
  const points = (
    <ul
      className={cn(
        "list-disc space-y-2 pl-5",
        brand ? "mt-5 text-[15px] text-stone-700 leading-normal marker:text-stone-400" : "text-sm",
      )}
    >
      <li>You own or manage this business, or its owner has asked you to act for it.</li>
      <li>
        The business is told it was you who asked. If it already has owners on Salon Staff, one of
        them has to say yes.
      </li>
      <li>
        You're responsible for its page, its jobs and its team here, and for keeping its details
        right.
      </li>
      <li>
        Claiming a business you don't run breaks our terms: we can suspend or close your account.
      </li>
    </ul>
  );
  const terms = (
    <p className={brand ? "mt-4 text-[15px] text-stone-600" : "text-muted-foreground text-sm"}>
      Read the{" "}
      <Link
        to="/terms"
        hash="hiring"
        target="_blank"
        className={
          brand
            ? "text-teal underline decoration-teal/40 underline-offset-[3px] hover:decoration-teal"
            : "underline"
        }
      >
        terms for salons
      </Link>
      .
    </p>
  );
  if (brand) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <BrandDialogContent>
          <DialogTitle className={BRAND_DIALOG_TITLE}>Before you claim {salonName}</DialogTitle>
          <DialogDescription className={BRAND_DIALOG_DESCRIPTION}>
            Only the people who run a salon can manage it on Salon Staff.
          </DialogDescription>
          {points}
          {terms}
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              className={cn(pill("light", "outline", "md"), "w-full")}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={cn(pill("light", "solid", "md"), "w-full")}
              onClick={onAgree}
            >
              I agree
            </button>
          </div>
        </BrandDialogContent>
      </Dialog>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Before you claim {salonName}</DialogTitle>
          <DialogDescription>
            Only the people who run a salon can manage it on Salon Staff.
          </DialogDescription>
        </DialogHeader>
        {points}
        {terms}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onAgree}>I agree</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "The code lasts 10 minutes." from when it was sent and when it stops working. */
function lasts(sentAt: string, expiresAt: string | null): string {
  if (!expiresAt) return "";
  const minutes = Math.round((Date.parse(expiresAt) - Date.parse(sentAt)) / 60_000);
  const span =
    minutes >= 120
      ? `${Math.round(minutes / 60)} hours`
      : `${minutes} minute${minutes === 1 ? "" : "s"}`;
  return `The code lasts ${span}.`;
}

function EnterCode({
  claim,
  salonName,
  codeAttempts,
  canResend,
  onResend,
  onStartAgain,
  onReview,
  onOwnersAsked,
  onClaimed,
}: {
  claim: Claim;
  salonName: string;
  codeAttempts: number;
  canResend: boolean;
  onResend: () => Promise<void>;
  onStartAgain: () => void;
  onReview: () => Promise<void>;
  /** The code was right, and the salon's owners are asked to say yes (D-62). */
  onOwnersAsked: (claim: Claim) => void;
  onClaimed: (salon: ClaimedSalon) => void;
}) {
  const router = useRouter();
  const action = useAction();
  const other = useAction();
  const brand = useBrandFrame();
  const muted = useMuted();
  const where =
    claim.sentTo ??
    (claim.via === "phone"
      ? "the salon's mobile"
      : claim.via === "call"
        ? "the salon's phone"
        : "the business's email");
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className={brand ? "font-semibold leading-6" : "font-medium"}>
          {claim.via === "phone"
            ? "We've texted a code to "
            : claim.via === "call"
              ? "We're calling "
              : "We've emailed a code to "}
          {where}
          {claim.via === "call" && " now"}
        </p>
        <p className={cn(muted, brand ? "text-[15px] leading-normal" : "text-sm")}>
          Sent {formatDate(claim.createdAt)}.{" "}
          {claim.via === "phone"
            ? "Ask whoever has that phone for it if it isn't yours."
            : claim.via === "call"
              ? "Answer it: a recording reads out a 6-digit code, more than once. Missed it? Call again in 5 minutes."
              : "Check the spam folder too. The email also has a button that does the same."}{" "}
          {lasts(claim.createdAt, claim.codeExpiresAt)}
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={action.submit(async (form) => {
          const code = String(form.get("code") ?? "").replace(/\D/g, "");
          if (code.length !== 6) throw new FormError("Enter the 6-digit code.");
          const done = unwrap(
            await api.POST("/v1/claims/{id}/code", {
              params: { path: { id: claim.id } },
              body: { code },
            }),
          );
          if (!done.salon) {
            onOwnersAsked(done.claim);
            return;
          }
          forgetMe();
          toast.success(`${done.salon.name} is yours`);
          await router.invalidate();
          onClaimed(done.salon);
        })}
      >
        <Field
          label="Code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={7}
          placeholder="123456"
          className="max-w-48"
          autoFocus
          hint={`${codeAttempts} tries, then start again.`}
          error={
            action.errors.code &&
            [action.errors.code, action.problem?.hint].filter(Boolean).join(". ")
          }
        />
        {!action.errors.code && <Problem message={action.message} />}
        <Submit pending={action.pending}>Confirm {salonName}</Submit>
      </form>
      <div className={cn("space-y-2 border-t pt-4 text-sm", brand && "border-hairline pt-5")}>
        <p className={muted}>Didn't get it?</p>
        <div className="flex flex-wrap gap-2">
          {canResend ? (
            <Act kind="outline" disabled={other.pending} onClick={() => other.run(onResend)}>
              {claim.via === "call" ? "Call again" : "Send a new code"}
            </Act>
          ) : (
            <Act kind="outline" onClick={onStartAgain}>
              Start again
            </Act>
          )}
          <Act kind="quiet" disabled={other.pending} onClick={() => other.run(onReview)}>
            Ask Salon Staff to check instead
          </Act>
        </div>
        <Problem message={other.message} />
      </div>
    </div>
  );
}
