/**
 * The app's Pill (D-44) for the pages in the brand (the share page, D-60, and the public pages,
 * D-63): fully round, ink filled for an area's one main action, an outline beside it.
 */
import { cn } from "@salonstaff/ui/lib/utils";

export type Tone = "light" | "dark";

export const PILL_SIZES = {
  sm: "h-10 px-4 text-sm",
  md: "h-12 px-5 text-[15px]",
  lg: "h-[52px] px-7 text-base",
} as const;

export type PillSize = keyof typeof PILL_SIZES;

const PILL_LOOKS = {
  light: {
    solid: "bg-stone-900 text-bone",
    outline: "border border-stone-900 text-stone-900 hover:bg-stone-900/5",
    // A second way, quieter than the outline: a hairline on white.
    soft: "border border-hairline bg-white text-stone-900 hover:bg-bone-muted",
    // Done, or on its way: the teal tint (You've applied).
    brand: "bg-teal-soft text-teal hover:bg-teal-soft/80",
  },
  dark: {
    solid: "bg-night-text text-night",
    outline: "border border-night-text text-night-text hover:bg-white/5",
    soft: "border border-night-line bg-night-raised text-night-text hover:bg-night-muted",
    brand: "bg-teal text-white",
  },
} as const;

export type PillKind = keyof (typeof PILL_LOOKS)["light"];

export const pill = (tone: Tone, kind: PillKind, size: PillSize = "lg") =>
  cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 disabled:pointer-events-none disabled:opacity-50",
    kind === "solid" && "hover:opacity-85",
    PILL_SIZES[size],
    PILL_LOOKS[tone][kind],
  );
