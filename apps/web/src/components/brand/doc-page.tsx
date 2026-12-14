/**
 * A page of writing in the brand (D-70): help, the terms, the privacy policy, how we verify, why we
 * built it, the data sources. The title in the serif (the page's one big moment, D-63), a line under
 * it, then sections with sans headings in a column narrow enough to read.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import type { ReactNode } from "react";
import { Overline } from "./parts";
import { FRAME } from "./public-frame";

/** A link in the writing: teal, underlined. */
export const DOC_LINK =
  "text-teal underline decoration-teal/40 underline-offset-[3px] transition-colors hover:decoration-teal";

/** A list in the writing. */
export const DOC_LIST = "list-disc space-y-2 pl-5";

export function DocPage({
  overline,
  title,
  description,
  children,
}: {
  overline?: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className={cn(FRAME, "pt-8 pb-16 sm:pt-14 sm:pb-24")}>
      <header className="max-w-[760px]">
        {overline && <Overline>{overline}</Overline>}
        <h1
          className={cn(
            "font-display text-[44px] leading-none tracking-[-1px] sm:text-[56px] lg:text-[64px] lg:tracking-[-1.2px]",
            overline && "mt-3",
          )}
        >
          {title}
        </h1>
        {description && (
          <p className="mt-4 max-w-[620px] text-[17px] text-stone-600 leading-normal sm:mt-5 sm:text-[19px]">
            {description}
          </p>
        )}
      </header>
      <div className="mt-10 max-w-[720px] space-y-10 text-[16px] text-stone-700 leading-[1.7] marker:text-stone-400 sm:mt-14 sm:space-y-12 [&_strong]:font-semibold [&_strong]:text-stone-900">
        {children}
      </div>
    </article>
  );
}

/** One part of the page, under its heading. `id` for links into it (`/terms#conduct`). */
export function DocSection({
  id,
  title,
  children,
  className,
}: {
  id?: string;
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("scroll-mt-24 space-y-3", className)}>
      <h2 className="font-bold text-[22px] text-stone-900 leading-7 tracking-[-0.3px]">{title}</h2>
      {children}
    </section>
  );
}
