/** The header and footer on every page. */
import { BRAND } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { authCall, errorMessage } from "@/lib/api";
import { forgetMe, type Me } from "@/lib/session";
import { ContactLink } from "./contact";

/** Signs out, then goes home, or to `href` (another kind's sign-in, say). */
export function useSignOut() {
  const router = useRouter();
  const navigate = useNavigate();
  return async (href?: string) => {
    try {
      await authCall("sign-out", {});
    } catch (error) {
      toast.error(errorMessage(error));
      return;
    }
    forgetMe();
    if (href) await navigate({ href });
    else await navigate({ to: "/" });
    await router.invalidate();
  };
}

export function SiteHeader({ me }: { me: Me | null }) {
  const signOut = useSignOut();
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link to="/" preload="intent" className="font-semibold">
          {BRAND.name}
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          <Button asChild variant="ghost" size="sm">
            <Link to="/jobs" preload="intent">
              Find jobs
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/salons" preload="intent">
              Salons
            </Link>
          </Button>
          {/* A job seeker's account doesn't see what's for salons (D-61). */}
          {me?.kind !== "seeker" && (
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/for-salons">For salons</Link>
            </Button>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-sm">
          {me ? (
            <>
              {/* Each account is one kind (D-61). */}
              {me.kind === "salon" ? (
                <>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/employer">Dashboard</Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/employer/account">Account</Link>
                  </Button>
                </>
              ) : (
                <>
                  <InboxBell unread={me.unreadMessages} />
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/applications">Applications</Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/account">Profile</Link>
                  </Button>
                </>
              )}
              <Button variant="outline" size="sm" onClick={() => signOut()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/sign-in">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/sign-in" search={{ as: "employer", next: "/employer" }}>
                  Post a job
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/** A job seeker's inbox, with how many salons' messages and number views they haven't seen. */
function InboxBell({ unread }: { unread: number }) {
  const label = unread > 0 ? `Inbox, ${unread} unread` : "Inbox";
  return (
    <Button asChild variant="ghost" size="icon-sm" className="relative">
      <Link to="/inbox" aria-label={label} title={label}>
        <Bell aria-hidden />
        {unread > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-medium text-[10px] text-primary-foreground"
            aria-hidden
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}

export function SiteFooter({ me }: { me: Me | null }) {
  return (
    <footer className="mt-12 border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-4 py-8 text-muted-foreground text-sm sm:px-6">
        <p>
          © {new Date().getFullYear()} {BRAND.name}
        </p>
        <nav className="flex flex-wrap gap-4">
          <Link to="/jobs" className="hover:underline">
            Jobs
          </Link>
          <Link to="/salons" className="hover:underline">
            Salons
          </Link>
          {me?.kind !== "seeker" && (
            <Link to="/for-salons" className="hover:underline">
              For salons
            </Link>
          )}
          <Link to="/terms" className="hover:underline">
            Terms
          </Link>
          <Link to="/privacy" className="hover:underline">
            Privacy
          </Link>
          <Link to="/how-we-verify" className="hover:underline">
            How we verify
          </Link>
          <Link to="/why-we-built-salon-staff" className="hover:underline">
            Why {BRAND.name}
          </Link>
          <Link to="/help" className="hover:underline">
            Help
          </Link>
          <ContactLink className="hover:underline">Contact</ContactLink>
        </nav>
        <DataCredits />
      </div>
    </footer>
  );
}

/** One external link in the credits. */
function Credit({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="underline hover:text-foreground" rel="noopener">
      {children}
    </a>
  );
}

/**
 * The open data the directory and suburb search are built from (D-09), credited as their licences
 * ask. Keep it in step with tools/directory/README.md. Both frames show it.
 */
export function DataCredits() {
  return (
    <p className="basis-full text-xs">
      Business listings and suburbs include data from the{" "}
      <Credit href="https://overturemaps.org">Overture Maps Foundation</Credit> (
      <Credit href="https://cdla.dev/permissive-2-0/">CDLA Permissive 2.0</Credit>), the{" "}
      <Credit href="https://www.abs.gov.au">Australian Bureau of Statistics</Credit> (
      <Credit href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Credit>) and the{" "}
      <Credit href="https://abr.business.gov.au">Australian Business Register</Credit> (
      <Credit href="https://creativecommons.org/licenses/by/3.0/au/">CC BY 3.0 AU</Credit>).
    </p>
  );
}
