/**
 * Form pieces in the brand (D-63), as the contact form (D-66) and sign-in (D-67) have them: a
 * white field with a hairline, a bold label over it, and errors in red under it. The endorsement,
 * invite and claim pages are made of them too (D-71).
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";

export const BRAND_INPUT =
  "block h-12 w-full rounded-2xl border border-hairline bg-white px-4 text-base outline-none placeholder:text-stone-500 focus-visible:border-stone-400 focus-visible:ring-3 focus-visible:ring-teal/30 aria-invalid:border-red-700";

/**
 * A native select in the brand's field, with our own chevron inset as far as the text is (the
 * browser's sits against the edge and differs between browsers).
 */
export function BrandSelect({ className, ...select }: ComponentProps<"select">) {
  return (
    <div className={cn("relative", className)}>
      <select className={cn(BRAND_INPUT, "cursor-pointer appearance-none pr-11")} {...select} />
      <ChevronDown
        className="-translate-y-1/2 pointer-events-none absolute top-1/2 right-4 size-[18px] text-stone-500"
        aria-hidden
      />
    </div>
  );
}

interface FieldProps {
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
}

/** The label over a control, and its error or hint under it; the control gets `id` and the aria. */
function Labelled({
  label,
  error,
  hint,
  className,
  control,
}: FieldProps & {
  className?: string | undefined;
  control: (aria: {
    id: string;
    "aria-invalid": true | undefined;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block font-semibold text-sm">
        {label}
      </label>
      <div className="mt-2">
        {control({
          id,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
        })}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-red-700 text-sm">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-stone-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A labelled text field. */
export function BrandField({
  label,
  error,
  hint,
  className,
  ...input
}: FieldProps & ComponentProps<"input">) {
  return (
    <Labelled
      label={label}
      error={error}
      hint={hint}
      className={className}
      control={(aria) => <input {...aria} className={BRAND_INPUT} {...input} />}
    />
  );
}

/** A labelled box for a few lines of writing. */
export function BrandTextArea({
  label,
  error,
  hint,
  className,
  ...textarea
}: FieldProps & ComponentProps<"textarea">) {
  return (
    <Labelled
      label={label}
      error={error}
      hint={hint}
      className={className}
      control={(aria) => (
        <textarea {...aria} className={cn(BRAND_INPUT, "h-auto resize-y py-3")} {...textarea} />
      )}
    />
  );
}

/** A labelled `BrandSelect` of options, with an empty first choice when there's a placeholder. */
export function BrandSelectField({
  label,
  error,
  hint,
  className,
  options,
  placeholder,
  ...select
}: FieldProps &
  ComponentProps<"select"> & {
    options: readonly { value: string; label: string }[];
    placeholder?: string;
  }) {
  return (
    <Labelled
      label={label}
      error={error}
      hint={hint}
      className={className}
      control={(aria) => (
        <BrandSelect {...aria} {...select}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </BrandSelect>
      )}
    />
  );
}

/** A tick box with its words beside it, as the apply form's work rights box (D-63). */
export function BrandCheckbox({
  label,
  className,
  ...input
}: { label: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label
      className={cn("flex cursor-pointer items-start gap-3 text-[15px] leading-snug", className)}
    >
      <input
        type="checkbox"
        className="mt-px size-5 shrink-0 cursor-pointer accent-stone-900"
        {...input}
      />
      <span>{label}</span>
    </label>
  );
}

/**
 * Where things stand, in a box: on white with a hairline, or in red when something's wrong (an
 * expired link, say). `inset` is for one on a white sheet: filled with bone instead.
 */
export function BrandNotice({
  title,
  tone = "default",
  inset = false,
  className,
  children,
}: {
  title?: ReactNode;
  tone?: "default" | "destructive";
  inset?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const bad = tone === "destructive";
  return (
    <div
      role={bad ? "alert" : undefined}
      className={cn(
        "rounded-2xl p-5",
        bad
          ? "bg-red-50 text-red-900"
          : inset
            ? "bg-bone-muted"
            : "border border-hairline bg-white",
        className,
      )}
    >
      {title && <p className="font-semibold leading-6">{title}</p>}
      {children && (
        <div
          className={cn(
            "text-[15px] leading-normal",
            title && "mt-1",
            bad ? "text-red-800" : "text-stone-600",
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** What went wrong with the whole form. */
export function BrandError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-red-800 text-sm">
      {message}
    </p>
  );
}

/** "or get a code by email", between two hairlines. */
export function BrandOr({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-[13px] text-stone-500">
      <span className="h-px flex-1 bg-hairline" />
      {children}
      <span className="h-px flex-1 bg-hairline" />
    </div>
  );
}
