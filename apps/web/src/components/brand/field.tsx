/**
 * Form pieces in the brand (D-63), as the contact form (D-66) and sign-in (D-67) have them: a
 * white field with a hairline, a bold label over it, and errors in red under it.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { type ComponentProps, type ReactNode, useId } from "react";

export const BRAND_INPUT =
  "block h-12 w-full rounded-2xl border border-hairline bg-white px-4 text-base outline-none placeholder:text-stone-500 focus-visible:border-stone-400 focus-visible:ring-3 focus-visible:ring-teal/30 aria-invalid:border-red-700";

/** A labelled text field. */
export function BrandField({
  label,
  error,
  hint,
  className,
  ...input
}: { label: string; error?: string | undefined; hint?: ReactNode } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block font-semibold text-sm">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(BRAND_INPUT, "mt-2")}
        {...input}
      />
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
