/**
 * The contact form (D-66): a dialog any page can open, with `useContact()?.open("billing")`,
 * `<ContactLink subject="billing">`, or `?contact=billing` in the address. It sends to
 * POST /v1/contact, which the app uses too. Name, email and phone come from the account when
 * signed in; signed out, Turnstile asks first (`useHumanCheck`, D-56). In the brand's look on the
 * redesigned pages (D-63), plain shadcn everywhere else: `__root.tsx` says which.
 */
import {
  BRAND,
  CONTACT_FORM_LIMITS,
  CONTACT_PREFERENCES,
  CONTACT_SUBJECT_VALUES,
  CONTACT_SUBJECTS,
  type ContactPreference,
  type ContactSubject,
  contactMessageSchema,
} from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@salonstaff/ui/components/dialog";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import { cn } from "@salonstaff/ui/lib/utils";
import { useLocation, useRouteContext } from "@tanstack/react-router";
import { X } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import { api, unwrap } from "@/lib/api";
import type { Me } from "@/lib/session";
import { humanHeaders } from "@/lib/turnstile";
import { pill } from "./brand/pill";
import {
  FormMessage,
  formText,
  parse,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
  useAction,
} from "./form";
import { useHumanCheck } from "./human-check";

export type ContactLook = "brand" | "plain";

interface ContactApi {
  /** Opens the form, with `subject` chosen if given. */
  open: (subject?: ContactSubject) => void;
}

const ContactContext = createContext<ContactApi | null>(null);

/** The form's opener, or null outside the provider (the holding page). */
export const useContact = () => useContext(ContactContext);

const isSubject = (value: unknown): value is ContactSubject =>
  typeof value === "string" && (CONTACT_SUBJECT_VALUES as readonly string[]).includes(value);

/** The address parameter that opens the form: `?contact=billing`, or `?contact` for none chosen. */
const PARAM = "contact";

export function ContactProvider({ look, children }: { look: ContactLook; children: ReactNode }) {
  const [shown, setShown] = useState<{ open: boolean; subject?: ContactSubject; key: number }>({
    open: false,
    key: 0,
  });
  const open = useCallback(
    (subject?: ContactSubject) =>
      setShown((was) => ({ open: true, ...(subject ? { subject } : {}), key: was.key + 1 })),
    [],
  );
  const value = useMemo(() => ({ open }), [open]);

  // `?contact=…` opens it once the page is in the browser, then leaves the address, so a reload
  // doesn't open it again. Not through the router, which would read the page's data again.
  const asked = useLocation({
    select: (location) => (location.search as Record<string, unknown>)[PARAM],
  });
  useEffect(() => {
    if (asked === undefined) return;
    open(isSubject(asked) ? asked : undefined);
    const url = new URL(window.location.href);
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url);
  }, [asked, open]);

  return (
    <ContactContext.Provider value={value}>
      {children}
      <Dialog open={shown.open} onOpenChange={(open) => setShown((was) => ({ ...was, open }))}>
        {look === "brand" ? (
          <BrandShell>
            <ContactForm key={shown.key} look={look} subject={shown.subject} />
          </BrandShell>
        ) : (
          <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
            <ContactForm key={shown.key} look={look} subject={shown.subject} />
          </DialogContent>
        )}
      </Dialog>
    </ContactContext.Provider>
  );
}

/** The share page's and job ad's dialog (D-60, D-63): bone, a round close, the serif title. */
function BrandShell({ children }: { children: ReactNode }) {
  return (
    <DialogContent
      showCloseButton={false}
      className="max-h-[92dvh] gap-0 overflow-y-auto rounded-[28px] bg-bone p-6 text-stone-900 ring-hairline sm:max-w-[560px] sm:p-7"
    >
      <DialogClose
        aria-label="Close"
        className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-bone-muted text-stone-900 hover:bg-hairline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 sm:top-6 sm:right-6"
      >
        <X className="size-4" strokeWidth={2.4} aria-hidden />
      </DialogClose>
      {children}
    </DialogContent>
  );
}

/**
 * A link that opens the form, with `subject` chosen. Without the provider (the holding page) it's
 * an email to support instead.
 */
export function ContactLink({
  subject,
  children,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { subject?: ContactSubject }) {
  const contact = useContact();
  if (!contact) {
    return (
      <a href={`mailto:${BRAND.supportEmail}`} {...props}>
        {children}
      </a>
    );
  }
  return (
    <a
      href={`?${PARAM}=${subject ?? ""}`}
      {...props}
      onClick={(event) => {
        props.onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        contact.open(subject);
      }}
    >
      {children}
    </a>
  );
}

/** +61412345678 as 0412 345 678, and a landline as 03 9876 5432, for the field. */
function localPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const mobile = e164.match(/^\+61(4\d{2})(\d{3})(\d{3})$/);
  if (mobile) return `0${mobile[1]} ${mobile[2]} ${mobile[3]}`;
  const landline = e164.match(/^\+61([2378])(\d{4})(\d{4})$/);
  if (landline) return `0${landline[1]} ${landline[2]} ${landline[3]}`;
  return e164;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

interface Sent {
  name: string;
  by: ContactPreference;
  to: string;
}

function ContactForm({ look, subject }: { look: ContactLook; subject?: ContactSubject }) {
  const { me } = useRouteContext({ from: "__root__" });
  const action = useAction();
  const human = useHumanCheck();
  const [sent, setSent] = useState<Sent | null>(null);
  const [by, setBy] = useState<ContactPreference>(
    me && !me.email && (me.phoneNumber || me.contactPhone) ? "phone" : "email",
  );

  const title = sent ? "Message sent" : "Contact us";
  const description = sent
    ? `Thanks${sent.name ? `, ${firstName(sent.name)}` : ""}. We'll ${
        sent.by === "phone" ? `call or text you on ${sent.to}` : `reply by email to ${sent.to}`
      }.`
    : `Questions, problems or ideas: write to the ${BRAND.name} team.`;

  const submit = action.submit(async (form) => {
    const body = parse(contactMessageSchema, {
      ...formText(form),
      page: window.location.pathname,
    });
    // Signed in, the account is enough (D-56): Turnstile asks only someone signed out.
    const headers = me ? {} : humanHeaders(await human.token());
    unwrap(await api.POST("/v1/contact", { body, headers }));
    setSent({
      name: body.name,
      by: body.preferredContact,
      to: (body.preferredContact === "phone" ? localPhone(body.phone) : body.email) ?? "",
    });
  });

  if (look === "brand") {
    return (
      <>
        <DialogTitle className="pr-10 font-display font-normal text-[34px] leading-[1.1] sm:text-4xl">
          {title}
        </DialogTitle>
        <DialogDescription className="mt-1 text-[15px] text-stone-600">
          {description}
        </DialogDescription>
        {sent ? (
          <DialogClose className={cn(pill("light", "solid", "lg"), "mt-6 w-full")}>
            Done
          </DialogClose>
        ) : (
          <form className="mt-5 grid gap-4" onSubmit={submit} noValidate>
            <Fields look={look} me={me} subject={subject} by={by} setBy={setBy} action={action} />
            {!me && human.box}
            {action.message && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-red-800 text-sm">
                {action.message}
              </p>
            )}
            <button
              type="submit"
              disabled={action.pending}
              className={cn(pill("light", "solid", "lg"), "mt-2 w-full")}
            >
              {action.pending ? "Sending…" : "Send message"}
            </button>
          </form>
        )}
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {sent ? (
        <DialogFooter>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogFooter>
      ) : (
        <form className="grid gap-4" onSubmit={submit} noValidate>
          <Fields look={look} me={me} subject={subject} by={by} setBy={setBy} action={action} />
          {!me && human.box}
          <FormMessage message={action.message} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={action.pending}>
                Cancel
              </Button>
            </DialogClose>
            <SubmitButton pending={action.pending}>Send message</SubmitButton>
          </DialogFooter>
        </form>
      )}
    </>
  );
}

function Fields({
  look,
  me,
  subject,
  by,
  setBy,
  action,
}: {
  look: ContactLook;
  me: Me | null;
  subject: ContactSubject | undefined;
  by: ContactPreference;
  setBy: (by: ContactPreference) => void;
  action: ReturnType<typeof useAction>;
}) {
  const id = useId();
  const { errors } = action;
  const phone = localPhone(me?.phoneNumber ?? me?.contactPhone);
  if (look === "plain") {
    return (
      <>
        <SelectField
          label="What's it about?"
          name="subject"
          options={CONTACT_SUBJECTS}
          placeholder="Choose one"
          defaultValue={subject ?? ""}
          error={errors.subject}
        />
        <TextField
          label="Your name"
          name="name"
          autoComplete="name"
          defaultValue={me?.name ?? ""}
          error={errors.name}
        />
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={me?.email ?? ""}
            error={errors.email}
          />
          <TextField
            label="Phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            defaultValue={phone}
            error={errors.phone}
          />
        </div>
        <div className="grid gap-2">
          <Label id={`${id}-by`}>How should we get back to you?</Label>
          <RadioGroup
            name="preferredContact"
            value={by}
            onValueChange={(value) => setBy(value as ContactPreference)}
            aria-labelledby={`${id}-by`}
            className="flex gap-6"
          >
            {CONTACT_PREFERENCES.map((option) => (
              <Label
                key={option.value}
                htmlFor={`${id}-${option.value}`}
                className="flex items-center gap-2 font-normal"
              >
                <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
                {option.label}
              </Label>
            ))}
          </RadioGroup>
        </div>
        <TextAreaField
          label="Message"
          name="message"
          rows={6}
          maxLength={CONTACT_FORM_LIMITS.messageMax}
          error={errors.message}
        />
      </>
    );
  }

  const input =
    "block h-12 w-full rounded-2xl border border-hairline bg-white px-4 text-base outline-none placeholder:text-stone-500 focus-visible:border-stone-400 focus-visible:ring-3 focus-visible:ring-teal/30 aria-invalid:border-red-700";
  const field = (
    name: string,
    label: string,
    control: (props: { id: string; "aria-invalid"?: true }) => ReactNode,
  ) => {
    const error = errors[name];
    return (
      <div>
        <label htmlFor={`${id}-${name}`} className="block font-semibold text-sm">
          {label}
        </label>
        <div className="mt-2">
          {control({ id: `${id}-${name}`, ...(error ? { "aria-invalid": true } : {}) })}
        </div>
        {error && <p className="mt-1.5 text-red-700 text-sm">{error}</p>}
      </div>
    );
  };
  return (
    <>
      {field("subject", "What's it about?", (props) => (
        <select
          {...props}
          name="subject"
          defaultValue={subject ?? ""}
          className={cn(input, "cursor-pointer")}
        >
          <option value="">Choose one</option>
          {CONTACT_SUBJECTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ))}
      {field("name", "Your name", (props) => (
        <input
          {...props}
          name="name"
          autoComplete="name"
          defaultValue={me?.name ?? ""}
          className={input}
        />
      ))}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {field("email", "Email", (props) => (
          <input
            {...props}
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={me?.email ?? ""}
            className={input}
          />
        ))}
        {field("phone", "Phone", (props) => (
          <input
            {...props}
            name="phone"
            type="tel"
            autoComplete="tel"
            defaultValue={phone}
            className={input}
          />
        ))}
      </div>
      <fieldset>
        <legend className="font-semibold text-sm">How should we get back to you?</legend>
        <div className="mt-2 flex gap-2">
          {CONTACT_PREFERENCES.map((option) => (
            <label
              key={option.value}
              className={cn(
                "inline-flex h-10 cursor-pointer items-center rounded-full border px-4 font-semibold text-sm transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-teal/40",
                by === option.value
                  ? "border-stone-900 bg-stone-900 text-bone"
                  : "border-hairline bg-white text-stone-900 hover:border-stone-400",
              )}
            >
              <input
                type="radio"
                name="preferredContact"
                value={option.value}
                checked={by === option.value}
                onChange={() => setBy(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      {field("message", "Message", (props) => (
        <textarea
          {...props}
          name="message"
          rows={6}
          maxLength={CONTACT_FORM_LIMITS.messageMax}
          className={cn(input, "h-auto resize-y py-3")}
        />
      ))}
    </>
  );
}
