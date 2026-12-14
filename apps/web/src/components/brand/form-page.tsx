/**
 * A page that's mostly one form, in the brand (D-63), as sign-in is (D-67): a narrow column with a
 * small label, the serif title and a line under it, then the form on a white sheet. The
 * endorsement, invite and claim pages are made of it (D-71).
 */
import { cn } from "@salonstaff/ui/lib/utils";
import type { ReactNode } from "react";
import { useWrongKind } from "@/components/wrong-kind";
import type { Me } from "@/lib/session";
import { Breadcrumbs, type Crumb, Overline } from "./parts";
import { pill } from "./pill";

const WIDTHS = { narrow: "max-w-[560px]", wide: "max-w-[720px]" } as const;

export function FormPage({
  overline,
  title,
  lead,
  crumbs,
  width = "narrow",
  children,
}: {
  overline: string;
  title: ReactNode;
  lead?: ReactNode;
  /** Where the page sits, above its label (a salon's claim page). */
  crumbs?: Crumb[];
  /** Wide for a form with fields side by side. */
  width?: keyof typeof WIDTHS;
  children?: ReactNode;
}) {
  return (
    <section className={cn("mx-auto w-full px-6 pt-6 pb-14 sm:pt-14 sm:pb-20", WIDTHS[width])}>
      {crumbs && <Breadcrumbs crumbs={crumbs} className="mb-6 sm:mb-8" />}
      <Overline>{overline}</Overline>
      <h1 className="mt-3 text-balance font-display text-[46px] leading-none tracking-[-1px] sm:text-[60px]">
        {title}
      </h1>
      {lead && (
        <p className="mt-4 text-pretty text-[17px] text-stone-600 leading-normal sm:text-[18px]">
          {lead}
        </p>
      )}
      {children && <div className="mt-7 grid gap-4">{children}</div>}
    </section>
  );
}

/** A white sheet on the bone ground, for a form (as the apply card is, D-63). */
export function Sheet({
  title,
  className,
  children,
}: {
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn("grid gap-4 rounded-3xl border border-hairline bg-white p-5 sm:p-6", className)}
    >
      {title && <h2 className="font-bold text-lg leading-6">{title}</h2>}
      {children}
    </div>
  );
}

/** Signed in as the other kind (D-61): what this page is for, and signing out to use it. */
export function WrongKindSheet({ me, what, here }: { me: Me; what: string; here: string }) {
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
