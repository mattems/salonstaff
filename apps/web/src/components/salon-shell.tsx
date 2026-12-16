/**
 * The salon management area's frame (D-20, D-76): a sidebar down the left with hiring across the
 * salons you reach (overview, jobs, applicants, messages), your salons, your business's team and
 * billing, and your account; the current page on the right. On a phone the sidebar is a sheet
 * behind the menu button. Someone on several businesses works in one at a time: a menu at the top
 * switches, with the others' unread messages on it.
 */
import { BRAND } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@salonstaff/ui/components/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import { Separator } from "@salonstaff/ui/components/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@salonstaff/ui/components/sidebar";
import { cn } from "@salonstaff/ui/lib/utils";
import { Logomark } from "@salonstaff/ui/logomark";
import { useNoSidebarShortcut } from "@salonstaff/ui/sidebar-shortcut";
import { Link, useLocation, useRouter } from "@tanstack/react-router";
import {
  Briefcase,
  Building2,
  Check,
  ChevronsUpDown,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  MessageSquare,
  Plus,
  Store,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect } from "react";
import { PersonAvatar } from "@/components/person-avatar";
import { useSignOut } from "@/components/site-chrome";
import type { Schemas } from "@/lib/api";
import { rememberBusiness } from "@/lib/salon-area";
import type { Me } from "@/lib/session";
import { useShownPathname } from "@/lib/shown-page";
import type { Area } from "@/routes/employer";

export type SalonSummary = Schemas["MySalonWithInbox"];
export type BusinessSummary = Schemas["Business"];

type Section =
  | "overview"
  | "jobs"
  | "applicants"
  | "messages"
  | "team"
  | "billing"
  | "account"
  | "onboarding";

interface HiringItem {
  section: Section;
  to: "/employer" | "/employer/jobs" | "/employer/applicants" | "/employer/messages";
  label: string;
  icon: LucideIcon;
}

const HIRING: HiringItem[] = [
  { section: "overview", to: "/employer", label: "Overview", icon: LayoutDashboard },
  { section: "jobs", to: "/employer/jobs", label: "Jobs", icon: Briefcase },
  { section: "applicants", to: "/employer/applicants", label: "Applicants", icon: Users },
  { section: "messages", to: "/employer/messages", label: "Messages", icon: MessageSquare },
];

const SECTION_LABEL: Record<Section, string> = {
  overview: "Overview",
  jobs: "Jobs",
  applicants: "Applicants",
  messages: "Messages",
  team: "Team",
  billing: "Billing",
  account: "Your account",
  onboarding: "Add a salon",
};

/**
 * Pages that use the whole width beside the sidebar instead of a centred column: the applicants
 * list, on its own page and on each job's (D-40).
 */
/** Pages that fill the space below the header edge to edge and scroll inside: Messages. */
const isFull = (pathname: string) => pathname === "/employer/messages";

const isWide = (pathname: string) =>
  pathname === "/employer/applicants" || /^\/employer\/[^/]+\/jobs\/[^/]+\/?$/.test(pathname);

function placeOf(pathname: string): { section: Section | null; salonId?: string; page?: string } {
  const [, , first, ...rest] = pathname.split("/");
  if (!first) return { section: "overview" };
  if (first in SECTION_LABEL) return { section: first as Section, page: rest[0] ?? "" };
  // `/employer/{salonId}/…`: a job, an application or a profile belong with the lists they're
  // opened from; the rest are the salon's own pages.
  const [page = "", next] = rest;
  if (page === "jobs") return { section: "jobs", salonId: first, page: next ?? "" };
  if (page === "applications" || page === "candidates") {
    return { section: "applicants", salonId: first, page };
  }
  return { section: null, salonId: first, page };
}

export function SalonShell({ me, area, children }: { me: Me; area: Area; children: ReactNode }) {
  const { salons, business } = area;
  useNoSidebarShortcut();
  // The page on screen, not the address: on a click the sidebar, breadcrumbs and width change
  // with the page, once it's ready, instead of around the old one.
  const pathname = useShownPathname();
  const place = placeOf(pathname);
  const current = salons.find((s) => s.id === place.salonId);
  const unread = salons.reduce((sum, s) => sum + s.unreadMessages, 0);
  const canPost = salons.some((s) => s.status === "active");
  const waiting = business?.canPay ? business.waitingRequests : 0;

  return (
    <SidebarProvider>
      <CloseSheetOnNavigate />
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                asChild
                tooltip={BRAND.name}
                className="group-data-[collapsible=icon]:justify-center"
              >
                <Link to="/employer">
                  <Logomark className="h-6! w-auto! group-data-[collapsible=icon]:h-5!" />
                  <span className="truncate font-semibold group-data-[collapsible=icon]:hidden">
                    {BRAND.name}
                  </span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            {area.businesses.length > 1 && business && (
              <BusinessSwitcher area={area} current={business} place={place} />
            )}
            {canPost && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip="Post a job"
                  className="bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
                >
                  <Link to="/employer/jobs/new" search={{ salon: current?.id }}>
                    <Plus />
                    <span>Post a job</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Hiring</SidebarGroupLabel>
            <SidebarMenu>
              {HIRING.map((item) => (
                <SidebarMenuItem key={item.section}>
                  <SidebarMenuButton
                    asChild
                    tooltip={
                      item.section === "messages" && unread > 0
                        ? `${item.label} (${unread} unread)`
                        : item.label
                    }
                    isActive={place.section === item.section}
                  >
                    <Link to={item.to}>
                      <item.icon />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                  {item.section === "messages" && unread > 0 && (
                    <>
                      <SidebarMenuBadge aria-label={`${unread} unread`}>
                        <Badge className="h-5 min-w-5 px-1 tabular-nums">{unread}</Badge>
                      </SidebarMenuBadge>
                      {/* Collapsed to icons, the count hides: a dot on the icon instead. */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute top-1 left-6 hidden size-2 rounded-full bg-primary ring-2 ring-sidebar group-data-[collapsible=icon]:block"
                      />
                    </>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>
              {salons.length === 1 ? "Your salon" : "Your salons"}
            </SidebarGroupLabel>
            <SidebarGroupAction asChild title="Add a salon">
              <Link to="/employer/onboarding">
                <Plus />
                <span className="sr-only">Add a salon</span>
              </Link>
            </SidebarGroupAction>
            <SidebarMenu>
              {salons.map((salon) => (
                <SidebarMenuItem key={salon.id}>
                  <SidebarMenuButton
                    asChild
                    tooltip={salon.name}
                    isActive={salon.id === place.salonId && place.section === null}
                  >
                    <Link to="/employer/$salonId" params={{ salonId: salon.id }}>
                      <Store />
                      <span className="truncate">{salon.name}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {salons.length === 0 && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={place.section === "onboarding"}>
                    <Link to="/employer/onboarding">
                      <Plus />
                      <span>Add your salon</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroup>

          {business && (
            <SidebarGroup>
              <SidebarGroupLabel className="truncate">
                {area.businesses.length > 1 ? "Business" : business.name}
              </SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Team" isActive={place.section === "team"}>
                    <Link to="/employer/team">
                      <UsersRound />
                      <span>Team</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {business.canPay && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      tooltip={waiting > 0 ? `Billing (${waiting} asked to pay)` : "Billing"}
                      isActive={place.section === "billing"}
                    >
                      <Link to="/employer/billing" search={{}}>
                        <CreditCard />
                        <span>Billing</span>
                      </Link>
                    </SidebarMenuButton>
                    {waiting > 0 && (
                      <SidebarMenuBadge aria-label={`${waiting} asked to pay`}>
                        <Badge className="h-5 min-w-5 px-1 tabular-nums">{waiting}</Badge>
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
              {business.role === "manager" && (
                <p className="px-2 py-1 text-muted-foreground text-xs group-data-[collapsible=icon]:hidden">
                  You're a manager here
                </p>
              )}
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarFooter>
          <AccountMenu me={me} />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className={cn("min-w-0", isFull(pathname) && "h-svh overflow-hidden")}>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-2 data-vertical:h-4 data-vertical:self-center"
          />
          <Crumbs place={place} salon={current} />
        </header>
        <div
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col",
            isFull(pathname) ? "min-h-0" : "p-4 md:p-6",
            !isWide(pathname) && !isFull(pathname) && "mx-auto max-w-6xl",
          )}
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Where switching business takes you: the same list across salons, or the overview. */
function landingOf(
  place: ReturnType<typeof placeOf>,
  next: BusinessSummary,
):
  | "/employer"
  | "/employer/jobs"
  | "/employer/applicants"
  | "/employer/messages"
  | "/employer/team"
  | "/employer/billing" {
  if (place.salonId || place.page) return "/employer";
  switch (place.section) {
    case "jobs":
      return "/employer/jobs";
    case "applicants":
      return "/employer/applicants";
    case "messages":
      return "/employer/messages";
    case "team":
      return "/employer/team";
    case "billing":
      return next.canPay ? "/employer/billing" : "/employer";
    default:
      return "/employer";
  }
}

/**
 * The business you're working in, and the others you're on (D-76), each with its unread
 * messages: a notification opens in its own business by itself, so this is for going looking.
 */
function BusinessSwitcher({
  area,
  current,
  place,
}: {
  area: Area;
  current: BusinessSummary;
  place: ReturnType<typeof placeOf>;
}) {
  const router = useRouter();
  const unreadIn = (id: string) =>
    area.allSalons
      .filter((s) => s.business?.id === id)
      .reduce((sum, s) => sum + s.unreadMessages, 0);
  const elsewhere = area.businesses
    .filter((b) => b.id !== current.id)
    .reduce((sum, b) => sum + unreadIn(b.id), 0);

  async function switchTo(next: BusinessSummary) {
    if (next.id === current.id) return;
    rememberBusiness(next.id);
    const to = landingOf(place, next);
    if (window.location.pathname === to && !window.location.search) await router.invalidate();
    else await router.navigate({ to });
  }

  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton
            size="lg"
            tooltip={
              elsewhere > 0 ? `${current.name} (${elsewhere} unread elsewhere)` : current.name
            }
          >
            <Building2 />
            <span className="grid flex-1 text-left leading-tight">
              <span className="truncate font-medium">{current.name}</span>
              <span className="truncate text-muted-foreground text-xs">
                {elsewhere > 0 ? `${elsewhere} unread elsewhere` : "Switch business"}
              </span>
            </span>
            <ChevronsUpDown className="ml-auto" />
            {elsewhere > 0 && (
              <span
                aria-hidden
                className="pointer-events-none absolute top-1 left-6 size-2 rounded-full bg-primary ring-2 ring-sidebar"
              />
            )}
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="start" className="min-w-64">
          <DropdownMenuLabel className="text-muted-foreground text-xs">
            Your businesses
          </DropdownMenuLabel>
          {area.businesses.map((b) => {
            const unread = unreadIn(b.id);
            return (
              <DropdownMenuItem key={b.id} onSelect={() => void switchTo(b)}>
                <Check className={cn(b.id !== current.id && "invisible")} />
                <span className="grid flex-1 leading-tight">
                  <span className="truncate">{b.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {b.role === "owner" ? "Owner" : "Manager"}
                  </span>
                </span>
                {unread > 0 && (
                  <Badge className="h-5 min-w-5 px-1 tabular-nums" aria-label={`${unread} unread`}>
                    {unread}
                  </Badge>
                )}
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/employer/onboarding" search={{ business: "new" }}>
              <Plus />
              Start a new business
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  );
}

function AccountMenu({ me }: { me: Me }) {
  const signOut = useSignOut();
  const name = me.name || me.email || "Your account";
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" tooltip={name}>
              <PersonAvatar name={name} photoUrl={me.photoUrl} />
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-medium">{name}</span>
                {me.email && me.email !== name && (
                  <span className="truncate text-muted-foreground text-xs">{me.email}</span>
                )}
              </span>
              <ChevronsUpDown className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="min-w-56">
            <DropdownMenuLabel className="text-muted-foreground text-xs">{name}</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link to="/employer/account">
                <UserRound />
                Your account
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/employer/onboarding">
                <Plus />
                Add a salon
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/">
                <ExternalLink />
                Go to the website
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

const SALON_PAGE_LABEL: Record<string, string> = {
  settings: "Salon details",
  applications: "Application",
  candidates: "Profile",
};

type Crumb = { label: string; to?: HiringItem["to"]; salonId?: string };

/** Where you are: a page across all salons, a salon's own page, or a job, application or
 * profile opened from one of the lists (that list first). */
function trailOf(place: ReturnType<typeof placeOf>, salon: SalonSummary | undefined): Crumb[] {
  const section = place.section ?? "overview";
  if (!place.salonId) {
    return place.section === "jobs" && place.page === "new"
      ? [{ label: "Jobs", to: "/employer/jobs" }, { label: "Post a job" }]
      : [{ label: SECTION_LABEL[section] }];
  }
  const id = place.salonId;
  const name = salon?.name ?? "Salon";
  if (place.section) {
    const list = HIRING.find((h) => h.section === place.section);
    const page =
      place.section === "jobs"
        ? place.page === "new"
          ? "New job"
          : "Job"
        : (SALON_PAGE_LABEL[place.page ?? ""] ?? "");
    return [
      { label: SECTION_LABEL[place.section], ...(list ? { to: list.to } : {}) },
      { label: name, salonId: id },
      { label: page },
    ];
  }
  return place.page
    ? [{ label: name, salonId: id }, { label: SALON_PAGE_LABEL[place.page] ?? place.page }]
    : [{ label: name }];
}

function Crumbs({
  place,
  salon,
}: {
  place: ReturnType<typeof placeOf>;
  salon: SalonSummary | undefined;
}) {
  const trail = trailOf(place, salon);
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {trail.map((crumb, i) => {
          const last = i === trail.length - 1;
          return (
            <Fragment key={`${crumb.salonId ?? crumb.to ?? ""}${crumb.label}`}>
              {i > 0 && <BreadcrumbSeparator className="hidden md:block" />}
              <BreadcrumbItem className={last ? "min-w-0" : "hidden md:inline-flex"}>
                {last ? (
                  <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                ) : crumb.salonId ? (
                  <BreadcrumbLink asChild>
                    <Link to="/employer/$salonId" params={{ salonId: crumb.salonId }}>
                      {crumb.label}
                    </Link>
                  </BreadcrumbLink>
                ) : crumb.to ? (
                  <BreadcrumbLink asChild>
                    <Link to={crumb.to}>{crumb.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** On a phone the sidebar is a sheet: closed again once you've picked a page from it. */
function CloseSheetOnNavigate() {
  const { setOpenMobile } = useSidebar();
  const { pathname } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on each new page, to close it.
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);
  return null;
}
