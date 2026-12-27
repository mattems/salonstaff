import { fillQuickReply, QUICK_REPLIES } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import { Input } from "@salonstaff/ui/components/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@salonstaff/ui/components/sheet";
import { ToggleGroup, ToggleGroupItem } from "@salonstaff/ui/components/toggle-group";
import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  ArrowLeft,
  LockIcon,
  MessagesSquare,
  MoreHorizontal,
  PanelRight,
  SearchIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useRefresh } from "@/components/account-profile";
import { StageBadge } from "@/components/applicant-bits";
import { ApplicantProfile } from "@/components/applicant-profile";
import { Conversation } from "@/components/conversation";
import { ConversationList } from "@/components/conversation-list";
import { EmptyState } from "@/components/page";
import { PersonAvatar } from "@/components/person-avatar";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { forBusiness, useSalons } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

interface MessagesSearch {
  /** The salon the conversation is with (and, without `with`, only its conversations listed). */
  salon?: string | undefined;
  /** Their candidate ID: the conversation open on the right. */
  with?: string | undefined;
}

/**
 * Your salons' conversations (D-19, D-20): with applicants, and with people found by their
 * profile, at every salon you're on. Laid out like a support desk, filling the screen: the
 * conversations on the left, the chosen one in the middle (`?salon=` and `?with=` their candidate
 * ID, which may have no messages yet when the team starts one from a profile), and who they are
 * and their applications on the right. Narrower, one pane at a time; the details open in a sheet.
 */
export const Route = createFileRoute("/employer/messages")({
  validateSearch: (search: Record<string, unknown>): MessagesSearch => ({
    salon: typeof search.salon === "string" ? search.salon : undefined,
    with: typeof search.with === "string" ? search.with : undefined,
  }),
  loaderDeps: ({ search }) => ({ salon: search.salon, with: search.with }),
  loader: async ({ deps, ...context }) => {
    const path = { salonId: deps.salon ?? "" };
    const open = Boolean(deps.salon && deps.with);
    // The thread carries the contact options: loading the full profile here would count a
    // profile view each time the team reads their messages (D-43). The list is the business's
    // (D-76): a conversation's own salon makes its business the one you're in.
    const [list, thread] = await Promise.all([
      forBusiness(context, (businessId) =>
        api.GET("/v1/employer/conversations", { params: { query: { businessId } } }),
      ),
      open && deps.with
        ? api.GET("/v1/employer/salons/{salonId}/candidates/{userId}/conversation", {
            params: { path: { ...path, userId: deps.with } },
          })
        : Promise.resolve(null),
    ]);
    const found = thread && thread.response.status !== 404 ? unwrap(thread) : null;
    return { items: unwrap(list).items, thread: found, contact: found?.contact ?? null };
  },
  head: () => privatePage("Messages"),
  component: Messages,
});

type Thread = Schemas["CandidateConversation"];
type Filter = "all" | "unread" | "closed";

function Messages() {
  const { items, thread } = Route.useLoaderData();
  const search = Route.useSearch();
  const selected = search.salon && search.with ? `${search.salon}/${search.with}` : undefined;

  if (items.length === 0 && !thread) {
    return (
      <div className="p-4 md:p-6">
        <h1 data-slot="page-title" className="mb-6 font-semibold text-2xl tracking-tight">
          Messages
        </h1>
        <EmptyState
          title="No conversations yet"
          description="Message an applicant from their application."
          action={
            <Button asChild variant="outline">
              <Link to="/employer/applicants">See your applicants</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1">
      <Inbox
        items={items}
        selected={selected}
        className={cn("w-full lg:w-80 lg:shrink-0 lg:border-r", thread && "hidden lg:flex")}
      />
      {thread ? (
        <ThreadView key={selected} salonId={search.salon as string} thread={thread} />
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center gap-2 text-muted-foreground text-sm lg:flex">
          <MessagesSquare className="size-8" aria-hidden />
          Choose a conversation to read it.
        </div>
      )}
    </div>
  );
}

/** The conversations, newest first: found by name, or narrowed to unread or closed ones. */
function Inbox({
  items,
  selected,
  className,
}: {
  items: Schemas["SalonConversationSummary"][];
  selected: string | undefined;
  className?: string;
}) {
  const salons = useSalons();
  const several = salons.length > 1;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const unread = items.filter((item) => item.unreadMessages > 0).length;
  const shown = items.filter(
    (item) =>
      item.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "all" ||
        (filter === "unread" && item.unreadMessages > 0) ||
        (filter === "closed" && item.closed)),
  );
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="space-y-3 border-b p-4">
        {/* In the brand's serif, as every salon page's title (D-77), sized to the column. */}
        <h1 className="font-display text-3xl leading-none tracking-[-0.5px]">Messages</h1>
        <div className="relative">
          <SearchIcon
            className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2.5 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name"
            aria-label="Search by name"
            className="pl-8"
          />
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={filter}
          onValueChange={(value) => value && setFilter(value as Filter)}
          aria-label="Show"
          className="w-full"
        >
          <ToggleGroupItem value="all" className="flex-1">
            All
          </ToggleGroupItem>
          <ToggleGroupItem value="unread" className="flex-1">
            Unread{unread > 0 && ` (${unread})`}
          </ToggleGroupItem>
          <ToggleGroupItem value="closed" className="flex-1">
            Closed
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="p-4 text-muted-foreground text-sm">
            {filter === "unread"
              ? "You've read everything."
              : filter === "closed" && !query
                ? "No closed conversations."
                : "Nobody matches."}
          </p>
        ) : (
          <ConversationList
            pane
            me="salon"
            selected={selected}
            rows={shown.map((item) => ({
              key: `${item.salon.id}/${item.candidateId}`,
              title: item.name || "Deleted account",
              subtitle: [item.jobTitle ?? "Hasn't applied", several ? item.salon.name : null]
                .filter(Boolean)
                .join(" · "),
              tag: item.closed ? "Closed" : undefined,
              picture: <PersonAvatar name={item.name} photoUrl={item.photoUrl} />,
              lastMessage: item.lastMessage,
              lastMessageAt: item.lastMessageAt,
              unread: item.unreadMessages,
              link: (props) => (
                <Link
                  to="/employer/messages"
                  search={{ salon: item.salon.id, with: item.candidateId }}
                  {...props}
                />
              ),
            }))}
          />
        )}
      </div>
    </div>
  );
}

/**
 * One conversation, organised by what each part is for: who it's with along the top (and closing
 * it), the messages, then the composer with only what helps you write (quick replies, a catch-up)
 * beside Send. Their profile, with where their application is up to and the next step, sits on the
 * right on a wide screen and opens in a sheet otherwise (D-77).
 */
function ThreadView({ salonId, thread }: { salonId: string; thread: Thread }) {
  const salons = useSalons();
  const salon = salons.find((s) => s.id === salonId);
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [details, setDetails] = useState(false);
  const firstName = thread.name.split(" ")[0] || "them";
  const closing = useCloseConversation(salonId, thread.candidateId);
  // Written from the latest application, if there is one.
  const latest = thread.applications[0];
  const quickReplies = latest
    ? QUICK_REPLIES.map((reply) => ({
        label: reply.label,
        text: fillQuickReply(reply.text, {
          firstName,
          job: latest.jobTitle,
          salon: salon?.name ?? "",
        }),
      }))
    : [];
  // The newest note says they withdrew and the conversation is still open: offer to close it.
  const lastNote = thread.messages.findLast((m) =>
    ["withdrawn", "closed", "reopened"].includes(m.kind),
  );
  const withdrew = !thread.closed && lastNote?.kind === "withdrawn";

  // Opening it read their messages: bring the count on the tab down, once.
  const refreshed = useRef<string | null>(null);
  useEffect(() => {
    if (refreshed.current === thread.candidateId || !salon?.unreadMessages) return;
    refreshed.current = thread.candidateId;
    void refresh();
  }, [thread.candidateId, salon?.unreadMessages, refresh]);

  const banner = thread.contact.blocked ? (
    <Bar>
      <span className="flex-1">
        Your salon blocked {firstName}. They can't write to you or apply for your jobs.
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={closing.pending}
        onClick={() => void closing.unblock()}
      >
        Unblock
      </Button>
    </Bar>
  ) : thread.closed ? (
    <Bar>
      <LockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex-1">
        Closed. {firstName} can't write back until you reopen it or write to them.
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={closing.pending}
        onClick={() => void closing.run(false)}
      >
        Reopen
      </Button>
    </Bar>
  ) : withdrew ? (
    <Bar>
      <span className="flex-1">
        {firstName} withdrew their application. Close the conversation so they can't write back?
      </span>
      <Button size="sm" disabled={closing.pending} onClick={() => void closing.run(true)}>
        Close it
      </Button>
    </Bar>
  ) : null;

  return (
    <>
      <section
        className="flex min-w-0 flex-1 flex-col"
        aria-label={`Conversation with ${thread.name}`}
      >
        <header className="flex h-16 shrink-0 items-center gap-3 border-b px-4">
          <Button
            variant="ghost"
            size="icon-sm"
            className="-ml-2 lg:hidden"
            aria-label="Back to messages"
            onClick={() => navigate({ to: "/employer/messages", search: {} })}
          >
            <ArrowLeft aria-hidden />
          </Button>
          <PersonAvatar name={thread.name} photoUrl={thread.photoUrl} className="size-9" />
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 font-semibold">
              <span className="truncate">{thread.name || "Deleted account"}</span>
              {thread.closed && <Badge variant="outline">Closed</Badge>}
            </h2>
            <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
              <span className="truncate">
                {latest ? latest.jobTitle : "Hasn't applied to you"}
                {salons.length > 1 && salon && ` · ${salon.name}`}
              </span>
              {latest && <StageBadge status={latest.status} />}
            </p>
          </div>
          {/* Their profile is beside the conversation on a wide screen; narrower, a button opens it. */}
          <Button
            variant="outline"
            size="sm"
            className="xl:hidden"
            onClick={() => setDetails(true)}
          >
            <PanelRight aria-hidden />
            Profile
          </Button>
          {/* Closing is about the whole conversation, so it sits with who it's with, not by Send;
              on a phone, in a menu so their name fits. Once it's closed, the bar above the
              composer offers to reopen it. */}
          {!thread.closed && thread.messages.length > 0 && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
                disabled={closing.pending}
                onClick={() => void closing.run(true)}
              >
                <LockIcon aria-hidden />
                Close<span className="sr-only xl:not-sr-only"> conversation</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="sm:hidden"
                    aria-label="More for this conversation"
                  >
                    <MoreHorizontal aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto min-w-48">
                  <DropdownMenuItem
                    disabled={closing.pending}
                    onSelect={() => void closing.run(true)}
                  >
                    <LockIcon aria-hidden />
                    Close conversation
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </header>
        <Conversation
          pane
          messages={thread.messages}
          me="salon"
          livePath={`/api/v1/employer/salons/${salonId}/candidates/${thread.candidateId}/live`}
          canSend={thread.canSend}
          sendHint={thread.sendHint}
          quickReplies={quickReplies}
          placeholder={
            thread.closed ? `Write to ${firstName} to reopen it…` : `Write to ${firstName}…`
          }
          emptyMessage={
            thread.applications.length
              ? `No messages yet. Write to ${firstName} here.`
              : `Introduce your salon. Until ${firstName} replies, you can write once a day.`
          }
          banner={banner}
          catchUps={{
            items: thread.catchUps,
            ask: async () =>
              unwrap(
                await api.POST("/v1/employer/salons/{salonId}/candidates/{userId}/summary", {
                  params: { path: { salonId, userId: thread.candidateId } },
                }),
              ),
            setHidden: async (id, hidden) =>
              unwrap(
                await api.PATCH(
                  "/v1/employer/salons/{salonId}/candidates/{userId}/catch-ups/{id}",
                  {
                    params: { path: { salonId, userId: thread.candidateId, id } },
                    body: { hidden },
                  },
                ),
              ),
            remove: async (id) =>
              unwrap(
                await api.DELETE(
                  "/v1/employer/salons/{salonId}/candidates/{userId}/catch-ups/{id}",
                  { params: { path: { salonId, userId: thread.candidateId, id } } },
                ),
              ),
          }}
          send={async (body) => {
            unwrap(
              await api.POST("/v1/employer/salons/{salonId}/candidates/{userId}/messages", {
                params: { path: { salonId, userId: thread.candidateId } },
                body: { body, ...(latest ? { applicationId: latest.id } : {}) },
              }),
            );
          }}
        />
      </section>
      <aside
        className="hidden w-80 shrink-0 overflow-y-auto border-l xl:block 2xl:w-96"
        aria-label={`About ${thread.name}`}
      >
        <Details salonId={salonId} salonName={salon?.name} thread={thread} />
      </aside>
      <Sheet open={details} onOpenChange={setDetails}>
        <SheetContent className="overflow-y-auto xl:hidden">
          <SheetHeader className="sr-only">
            <SheetTitle>About {thread.name}</SheetTitle>
            <SheetDescription>Their application and profile.</SheetDescription>
          </SheetHeader>
          {/* Below the sheet's close button, not beside their name. */}
          <div className="pt-6">
            <Details salonId={salonId} salonName={salon?.name} thread={thread} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** A line just above the composer: that they're blocked, that it's closed, or that they withdrew. */
function Bar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-muted/50 px-4 py-2 text-sm">
      {children}
    </div>
  );
}

/**
 * Their whole profile beside the conversation, as everywhere a salon sees one (D-77). Loading it
 * counts as a profile view, once a day per salon (D-43), as opening their profile always has.
 */
function Details({
  salonId,
  salonName,
  thread,
}: {
  salonId: string;
  salonName?: string;
  thread: Thread;
}) {
  // The conversation is about their latest application; any others are a line under it.
  const latest = thread.applications[0];
  return (
    <div className="p-4">
      <ApplicantProfile
        key={thread.candidateId}
        salonId={salonId}
        salonName={salonName}
        candidateId={thread.candidateId}
        name={thread.name || "Deleted account"}
        photoUrl={thread.photoUrl}
        person={thread.candidate}
        verification={thread.verification}
        application={
          latest && {
            id: latest.id,
            status: latest.status,
            jobId: latest.jobId,
            jobTitle: latest.jobTitle,
            createdAt: latest.createdAt,
            coverNote: latest.coverNote,
          }
        }
        inConversation
      />
    </div>
  );
}

/**
 * Closes or reopens the conversation (D-51), then reloads it. Closing can be undone at once.
 * `unblock` undoes a block made in the app (D-81).
 */
function useCloseConversation(salonId: string, userId: string) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function run(close: boolean) {
    setPending(true);
    try {
      const path = { salonId, userId };
      unwrap(
        close
          ? await api.POST("/v1/employer/salons/{salonId}/candidates/{userId}/conversation/close", {
              params: { path },
            })
          : await api.POST(
              "/v1/employer/salons/{salonId}/candidates/{userId}/conversation/reopen",
              {
                params: { path },
              },
            ),
      );
      await router.invalidate();
      if (close) {
        toast.success("Conversation closed", {
          action: { label: "Undo", onClick: () => void run(false) },
        });
      } else {
        toast.success("Conversation reopened");
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  async function unblock() {
    setPending(true);
    try {
      unwrap(
        await api.DELETE("/v1/employer/salons/{salonId}/blocked-candidates/{userId}", {
          params: { path: { salonId, userId } },
        }),
      );
      await router.invalidate();
      toast.success("Unblocked");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return { pending, run, unblock };
}
