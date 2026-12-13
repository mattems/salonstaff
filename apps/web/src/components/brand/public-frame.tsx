/**
 * The header and footer of the redesigned public pages (D-63), on the bone ground. Every other
 * page keeps `site-chrome.tsx`'s until it's redesigned; `__root.tsx` picks which.
 */
import { BRAND } from "@salonstaff/shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@salonstaff/ui/components/sheet";
import { cn } from "@salonstaff/ui/lib/utils";
import { Logomark } from "@salonstaff/ui/logomark";
import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { type ReactNode, useState } from "react";
import { initials } from "@/lib/format";
import type { Me } from "@/lib/session";
import { useShownPathname } from "@/lib/shown-page";
import { ContactLink } from "../contact";
import { DataCredits, useSignOut } from "../site-chrome";
import { pill } from "./pill";

/** The width every public page lines up to: 1200px of content inside 24px sides. */
export const FRAME = "mx-auto w-full max-w-[1248px] px-6";

const navLink =
  "rounded-full px-3 py-2 font-medium text-[15px] text-stone-900 underline-offset-8 transition-colors hover:bg-stone-900/5";

function Brand() {
  return (
    <Link
      to="/"
      preload="intent"
      aria-label={`${BRAND.name} home`}
      className="flex items-center gap-2.5 rounded-md text-stone-900 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40"
    >
      <Logomark className="h-[30px] w-auto text-teal" />
      <span className="font-bold text-[17px] tracking-[-0.2px]">{BRAND.name}</span>
    </Link>
  );
}

/** Find jobs, Salons and, except for a job seeker's account (D-61), For salons. */
function siteLinks(me: Me | null) {
  return [
    { to: "/jobs", label: "Find jobs" },
    { to: "/salons", label: "Salons" },
    ...(me?.kind === "seeker" ? [] : [{ to: "/for-salons", label: "For salons" }]),
  ] as const;
}

export function PublicHeader({ me }: { me: Me | null }) {
  const pathname = useShownPathname();
  const here = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  return (
    <header className={cn(FRAME, "flex h-16 items-center gap-7 sm:h-[76px]")}>
      <Brand />
      <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
        {siteLinks(me).map((link) => (
          <Link
            key={link.to}
            to={link.to}
            preload={link.to === "/for-salons" ? false : "intent"}
            aria-current={here(link.to) ? "page" : undefined}
            className={cn(navLink, here(link.to) && "underline decoration-2")}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <AccountLinks me={me} />
        <PhoneMenu me={me} />
      </div>
    </header>
  );
}

function AccountLinks({ me }: { me: Me | null }) {
  const signOut = useSignOut();
  if (!me) {
    return (
      <>
        <Link to="/sign-in" className={navLink}>
          Sign in
        </Link>
        <Link
          to="/sign-in"
          search={{ as: "employer", next: "/employer" }}
          className={cn(pill("light", "solid", "sm"), "hidden md:inline-flex")}
        >
          Post a job
        </Link>
      </>
    );
  }
  // Each account is one kind (D-61).
  if (me.kind === "salon") {
    return (
      <Link to="/employer" className={cn(pill("light", "outline", "sm"), "hidden md:inline-flex")}>
        Dashboard
      </Link>
    );
  }
  const unread = me.unreadMessages;
  return (
    <div className="hidden items-center gap-1 md:flex">
      <Link to="/applications" className={navLink}>
        Applications
      </Link>
      <Link to="/inbox" className={cn(navLink, "inline-flex items-center gap-1.5")}>
        Inbox
        {unread > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-teal px-1.5 font-semibold text-white text-xs">
            <span className="sr-only">, </span>
            {unread > 9 ? "9+" : unread}
            <span className="sr-only"> unread</span>
          </span>
        )}
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Your account"
          className="ml-1 rounded-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40"
        >
          <Avatar me={me} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem asChild>
            <Link to="/account">Your profile</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/account/security">Account and sign-in</Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Avatar({ me }: { me: Me }) {
  const photo = me.profile?.photoUrl ?? me.photoUrl;
  if (photo) {
    return <img src={photo} alt="" className="size-10 rounded-full object-cover" />;
  }
  return (
    <span className="flex size-10 items-center justify-center rounded-full bg-rose-tile font-semibold text-sm text-stone-900">
      {initials(me.name)}
    </span>
  );
}

/** On a phone: everything in the header, in a sheet from the side. */
function PhoneMenu({ me }: { me: Me | null }) {
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();
  const close = () => setOpen(false);
  const row =
    "flex min-h-[52px] items-center border-hairline border-b px-1 text-base text-stone-900";
  const account: { to: string; label: string; search?: Record<string, string> }[] = !me
    ? [
        { to: "/sign-in", label: "Sign in" },
        { to: "/sign-in", label: "Post a job", search: { as: "employer", next: "/employer" } },
      ]
    : me.kind === "salon"
      ? [
          { to: "/employer", label: "Dashboard" },
          { to: "/employer/account", label: "Account" },
        ]
      : [
          { to: "/applications", label: "Applications" },
          {
            to: "/inbox",
            label: me.unreadMessages > 0 ? `Inbox (${me.unreadMessages} unread)` : "Inbox",
          },
          { to: "/account", label: "Your profile" },
        ];
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Menu"
        className="flex size-11 items-center justify-center rounded-full text-stone-900 hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 md:hidden"
      >
        <Menu className="size-[22px]" aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="gap-0 bg-bone px-5 pt-14 text-stone-900">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">Pages on {BRAND.name}</SheetDescription>
        <nav aria-label="Site" className="flex flex-col border-hairline border-t">
          {siteLinks(me).map((link) => (
            <Link key={link.to} to={link.to} onClick={close} className={row}>
              {link.label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Account" className="mt-6 flex flex-col border-hairline border-t">
          {account.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              search={link.search}
              onClick={close}
              className={row}
            >
              {link.label}
            </Link>
          ))}
          {me && (
            <button
              type="button"
              onClick={() => {
                close();
                void signOut();
              }}
              className={cn(row, "w-full text-left")}
            >
              Sign out
            </button>
          )}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

function FooterLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-stone-600 hover:text-stone-900">
      {children}
    </Link>
  );
}

export function PublicFooter({ me }: { me: Me | null }) {
  return (
    <footer className="border-hairline border-t">
      <div
        className={cn(
          FRAME,
          "flex flex-wrap items-center gap-x-8 gap-y-4 py-8 text-sm text-stone-600 sm:pb-10",
        )}
      >
        <p className="flex items-center gap-2 font-semibold text-stone-900">
          <Logomark className="h-[22px] w-auto text-teal" />© {new Date().getFullYear()}{" "}
          {BRAND.name}
        </p>
        <nav aria-label="More" className="flex flex-wrap gap-x-5 gap-y-2">
          <FooterLink to="/jobs">Jobs</FooterLink>
          <FooterLink to="/salons">Salons</FooterLink>
          {me?.kind !== "seeker" && <FooterLink to="/for-salons">For salons</FooterLink>}
          <FooterLink to="/how-we-verify">How we verify</FooterLink>
          <FooterLink to="/why-we-built-salon-staff">Why {BRAND.name}</FooterLink>
          <FooterLink to="/help">Help</FooterLink>
          <ContactLink className="text-stone-600 hover:text-stone-900">Contact</ContactLink>
          <FooterLink to="/terms">Terms</FooterLink>
          <FooterLink to="/privacy">Privacy</FooterLink>
        </nav>
        <DataCredits />
      </div>
    </footer>
  );
}
