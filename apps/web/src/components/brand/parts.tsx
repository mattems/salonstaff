/**
 * Small pieces of the public pages in the app's brand (D-63, from the "Salon Staff" style guide):
 * section labels, the verified tick, a salon's logo, breadcrumbs, hairline rows, soft tiles and
 * facts. The colours and the serif are in `styles.css`.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { AppLink } from "../app-link";
import { initialsOf } from "../salon-brand";

/** A section's small label: 12px bold capitals, as the app labels its groups. */
export function Overline({
  children,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "h2" | "h3";
}) {
  return (
    <Tag
      className={cn(
        "font-bold text-stone-600 text-xs uppercase leading-4 tracking-[0.8px]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** The teal tick by a checked salon's name (D-62). */
export function VerifiedTick({ className }: { className?: string }) {
  return (
    <span title="Verified business" className="inline-flex shrink-0">
      <svg viewBox="0 0 24 24" className={cn("size-3.5", className)} aria-hidden>
        <circle cx="12" cy="12" r="11" className="fill-teal" />
        <path
          d="M7.5 12.3l3 3 6-6.3"
          fill="none"
          className="stroke-white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="sr-only">Verified business</span>
    </span>
  );
}

const LOGO_SIZES = {
  sm: "size-8 rounded-lg text-[11px]",
  md: "size-11 rounded-xl text-[15px]",
  lg: "size-[72px] rounded-[18px] text-xl sm:size-[88px] sm:rounded-[22px] sm:text-2xl",
} as const;

/** A salon's logo, or its initials in the same soft square. */
export function BrandLogo({
  name,
  logoUrl,
  size = "sm",
  className,
}: {
  name: string;
  logoUrl: string | null | undefined;
  size?: keyof typeof LOGO_SIZES;
  className?: string;
}) {
  const box = cn("shrink-0", LOGO_SIZES[size], className);
  if (logoUrl) {
    return <img src={logoUrl} alt="" className={cn(box, "bg-white object-cover")} />;
  }
  return (
    <span
      aria-hidden
      className={cn(
        box,
        "flex items-center justify-center bg-bone-muted font-semibold text-stone-600",
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

export type Crumb = { name: string; path: string };

/** Home / Jobs / Colourist / NSW, the last one the page itself. */
export function Breadcrumbs({ crumbs, className }: { crumbs: Crumb[]; className?: string }) {
  if (crumbs.length === 0) return null;
  const all = [{ name: "Home", path: "/" }, ...crumbs];
  return (
    <nav aria-label="Breadcrumb" className={cn("text-sm text-stone-600", className)}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {all.map((crumb, index) => (
          <Fragment key={crumb.path}>
            {index > 0 && (
              <li aria-hidden className="text-stone-400">
                /
              </li>
            )}
            <li>
              {index === all.length - 1 ? (
                <span aria-current="page" className="text-stone-900">
                  {crumb.name}
                </span>
              ) : (
                <AppLink preload href={crumb.path} className="hover:text-stone-900">
                  {crumb.name}
                </AppLink>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

/** A box of rows with hairlines between them: the app's MenuGroup. */
export function RowBox({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-hairline bg-white", className)}>
      {children}
    </div>
  );
}

/** A row in a `RowBox`: the hairline under it, teal-tint on hover and when it's the one chosen. */
export const rowLook = (current?: boolean) =>
  cn(
    "group -mb-px flex min-h-[52px] items-center justify-between gap-3 border-hairline border-b px-4 text-stone-900 transition-colors hover:bg-teal-tint focus-visible:bg-teal-tint focus-visible:outline-none",
    current && "bg-teal-tint font-semibold",
  );

/** The chevron at a row's end, teal when the row is hovered. */
export function RowChevron() {
  return (
    <ChevronRight
      className="size-3.5 shrink-0 text-stone-400 transition-colors group-hover:text-teal group-focus-visible:text-teal"
      strokeWidth={2.4}
      aria-hidden
    />
  );
}

/** One row in a `RowBox`: a link with a chevron. */
export function RowLink({
  href,
  children,
  current,
  className,
}: {
  href: string;
  children: ReactNode;
  current?: boolean;
  className?: string;
}) {
  return (
    <AppLink
      preload
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(rowLook(current), className)}
    >
      {children}
      <RowChevron />
    </AppLink>
  );
}

/** The warm accent for job seekers, the brand's pale teal for salons. */
const TILES = { rose: "bg-rose-tile", teal: "bg-teal-soft" } as const;

/** A soft tile for what to do next: a title in the serif, a line, and where it goes. */
export function SoftTile({
  tone,
  title,
  children,
  action,
  href,
}: {
  tone: keyof typeof TILES;
  title: string;
  children: ReactNode;
  action: string;
  href: string;
}) {
  return (
    <AppLink
      href={href}
      className={cn(
        "group flex min-h-48 flex-1 basis-80 flex-col justify-between gap-6 rounded-3xl p-6 text-stone-900 sm:p-7",
        TILES[tone],
      )}
    >
      <div>
        <h3 className="font-display text-[34px] leading-[1.05] sm:text-[40px]">{title}</h3>
        <p className="mt-2.5 max-w-md text-[15px] text-stone-700 sm:text-base">{children}</p>
      </div>
      <span className="inline-flex items-center gap-2 font-semibold">
        {action}
        <ArrowRight
          className="size-[18px] transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </span>
    </AppLink>
  );
}

/** A fact in a facts box: a teal icon, a small label and the value. */
export function Fact({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0 text-teal [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-stone-600 text-xs">{label}</dt>
        <dd className="font-semibold text-[15px] leading-snug">{children}</dd>
      </div>
    </div>
  );
}

/** The facts in a hairline box, as many across as fit. */
export function Facts({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-5 rounded-2xl border border-hairline bg-white p-5 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] sm:gap-x-6 sm:px-6",
        className,
      )}
    >
      {children}
    </dl>
  );
}
