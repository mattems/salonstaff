/**
 * The header and footer of the redesigned public pages (D-63), on the bone ground. Every other
 * page keeps `site-chrome.tsx`'s until it's redesigned; `__root.tsx` picks which.
 */
import { APP_STORE_URL, BRAND, PLAY_STORE_URL } from "@salonstaff/shared";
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
import { ArrowUpRight, Menu } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { initials } from "@/lib/format";
import { salonCtas } from "@/lib/salon-cta";
import type { Me } from "@/lib/session";
import { useShownPathname } from "@/lib/shown-page";
import { AppLink } from "../app-link";
import { ContactLink } from "../contact";
import { useSignOut } from "../site-chrome";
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

const footerLink =
  "font-medium text-[15px] text-stone-700 transition-colors hover:text-stone-900 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 rounded-sm";

function FooterLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className={footerLink}>
      {children}
    </Link>
  );
}

/** A link off the site (the app stores), with an arrow saying so. */
function FooterOut({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={cn(footerLink, "inline-flex items-center gap-1")}>
      {children}
      <ArrowUpRight className="size-4" aria-hidden />
    </a>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-[13px] text-stone-500">{title}</h2>
      <ul className="mt-4 flex flex-col items-start gap-3">{children}</ul>
    </nav>
  );
}

/**
 * The footer of the redesigned pages (D-69): the links in columns, the S and the year, and
 * "Salon Staff" huge in the serif along the bottom, cut off by the page's edge.
 */
export function PublicFooter({ me }: { me: Me | null }) {
  const forSalons = me?.kind !== "seeker";
  return (
    <footer className="isolate overflow-hidden border-hairline border-t bg-bone-muted">
      <div className={cn(FRAME, "pt-14 sm:pt-[72px]")}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
          <FooterColumn title={BRAND.name}>
            <li>
              <FooterLink to="/jobs">Find jobs</FooterLink>
            </li>
            <li>
              <FooterLink to="/salons">Salons</FooterLink>
            </li>
            <li>
              <FooterLink to="/how-we-verify">How we verify</FooterLink>
            </li>
            <li>
              <FooterLink to="/why-we-built-salon-staff">Why {BRAND.name}</FooterLink>
            </li>
          </FooterColumn>
          <FooterColumn title="The app">
            <li>
              <FooterOut href={APP_STORE_URL}>For iPhone</FooterOut>
            </li>
            <li>
              <FooterOut href={PLAY_STORE_URL}>For Android</FooterOut>
            </li>
          </FooterColumn>
          {/* Not for a job seeker's account (D-61). */}
          {forSalons && (
            <FooterColumn title="Hiring">
              <li>
                <FooterLink to="/for-salons">For salons</FooterLink>
              </li>
              {salonCtas(me).map((cta) => (
                <li key={cta.href}>
                  <AppLink href={cta.href} className={footerLink}>
                    {cta.label}
                  </AppLink>
                </li>
              ))}
            </FooterColumn>
          )}
          <FooterColumn title="Help">
            <li>
              <FooterLink to="/help">Help</FooterLink>
            </li>
            <li>
              <ContactLink className={footerLink}>Contact</ContactLink>
            </li>
            <li>
              <FooterLink to="/terms">Terms</FooterLink>
            </li>
            <li>
              <FooterLink to="/privacy">Privacy</FooterLink>
            </li>
            <li>
              <FooterLink to="/data-sources">Data sources</FooterLink>
            </li>
          </FooterColumn>
        </div>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-hairline border-t pt-8 sm:mt-16">
          <Logomark className="h-[34px] w-auto text-teal" />
          <p className="text-sm text-stone-500">
            © {new Date().getFullYear()} {BRAND.name}. All rights reserved.
          </p>
        </div>
        <FooterWordmark />
      </div>
    </footer>
  );
}

/**
 * The name as a backdrop, its letters as wide as the frame's content and cut off by the page's
 * edge, so hidden from screen readers. Sized to the box it's in (`cqw`): the serif's "Salon Staff"
 * is 3.5 times as wide as its size, from the left of the S, which starts 0.041em into its first
 * letter, to the right of the f, which overhangs its own.
 *
 * It comes into focus as the page scrolls down to it: faint, blurred, a little low and twice its
 * size as it comes into view, shrinking to its size and sharp and in place only at the very bottom,
 * and back again on the way up. It sits behind the rest of the footer (the footer is `isolate`),
 * so while it's big it never covers the links. With reduced motion, or before the page's script
 * runs, it's just there.
 */
function FooterWordmark() {
  const ref = useWordmarkReveal();
  return (
    <div ref={ref} className="@container relative -z-10 mt-6">
      <p
        aria-hidden
        className="pointer-events-none -mb-[0.2em] ml-[-0.041em] origin-bottom select-none whitespace-nowrap font-display text-[calc(100cqw/3.5)] text-hairline leading-[0.85] tracking-[-0.02em] transition-[opacity,filter,translate,scale] duration-300 ease-out [text-shadow:0_1px_0_rgba(255,255,255,0.8)]"
        style={WORDMARK_REVEAL}
      >
        {BRAND.name}
      </p>
    </div>
  );
}

/**
 * The wordmark by `--reveal`, from 0 (just coming into view) to 1 (scrolled to the end): 0.35em
 * low, blurred and twice its size at 0 (growing from its bottom centre, its ends cut off by the
 * footer's sides), rising, sharpening and shrinking all the way to 1, and fully opaque from 0.6.
 * Unset, it's 1. The short transition smooths the steps of a mouse wheel.
 */
const WORDMARK_REVEAL = {
  opacity: "calc(var(--reveal, 1) / 0.6)",
  filter: "blur(calc((1 - var(--reveal, 1)) * 0.08em))",
  translate: "0 calc((1 - var(--reveal, 1)) * 0.35em)",
  scale: "calc(2 - var(--reveal, 1))",
};

/**
 * Sets `--reveal` on the wordmark's box from the scroll position: how much of the box is on screen
 * against how much will be once the page is scrolled to its end. On a page too short to scroll
 * it's 1. Kept up to date when the page's length changes (a new page, a list loading) as well as
 * on scrolling. Not with reduced motion.
 */
function useWordmarkReveal() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let set = "";
    const update = () => {
      frame = 0;
      const showing = window.innerHeight - box.getBoundingClientRect().top;
      const left = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      // Within a pixel of the end counts as the end (fractional scrolling, phones' toolbars).
      const reveal = showing <= 0 ? 0 : left < 1 ? 1 : showing / (showing + left);
      const value = reveal.toFixed(3);
      if (value === set) return;
      set = value;
      box.style.setProperty("--reveal", value);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      box.style.removeProperty("--reveal");
    };
  }, []);
  return ref;
}
