import { fillQuickReply, QUICK_REPLIES } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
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
import { ArrowLeft, LockIcon, MessagesSquare, PanelRight, SearchIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useRefresh } from "@/components/account-profile";
import { Checks, StageBadge, StageMenu, stageLabel } from "@/components/applicant-bits";
import { ContactActions } from "@/components/contact-actions";
import { Conversation } from "@/components/conversation";
import { ConversationList } from "@/components/conversation-list";
import { EmptyState } from "@/components/page";
import { PersonAvatar } from "@/components/person-avatar";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { ago, rightToWorkLabel, roleLabel } from "@/lib/format";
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
        <h1 className="mb-6 font-semibold text-2xl tracking-tight">Messages</h1>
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
        <h1 className="font-semibold text-lg">Messages</h1>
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
 * One conversation: who it's with along the top, the messages, and the composer with its actions
 * (quick replies, a catch-up, closing it) beside Send. Their details sit on the right on wide
 * screens, and open in a sheet otherwise.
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

  const banner = thread.closed ? (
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
            <p className="truncate text-muted-foreground text-xs">
              {latest
                ? `${latest.jobTitle} · ${stageLabel(latest.status)}`
                : "Hasn't applied to you"}
              {salons.length > 1 && salon && ` · ${salon.name}`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="xl:hidden"
            onClick={() => setDetails(true)}
          >
            <PanelRight aria-hidden />
            Details
          </Button>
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
          actions={
            <>
              {latest && (
                <StageMenu
                  key={latest.status}
                  applicant={{
                    id: latest.id,
                    status: latest.status,
                    salon: { id: salonId, name: salon?.name ?? "" },
                    job: { title: latest.jobTitle },
                    candidate: { firstName, lastName: thread.name.split(" ").slice(1).join(" ") },
                  }}
                />
              )}
              {!thread.closed && thread.messages.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={closing.pending}
                  onClick={() => void closing.run(true)}
                >
                  <LockIcon aria-hidden />
                  Close<span className="sr-only sm:not-sr-only"> conversation</span>
                </Button>
              )}
            </>
          }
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
        className="hidden w-80 shrink-0 overflow-y-auto border-l xl:block"
        aria-label={`About ${thread.name}`}
      >
        <Details salonId={salonId} thread={thread} firstName={firstName} />
      </aside>
      <Sheet open={details} onOpenChange={setDetails}>
        <SheetContent className="overflow-y-auto xl:hidden">
          <SheetHeader className="sr-only">
            <SheetTitle>About {thread.name}</SheetTitle>
            <SheetDescription>Their profile, checks and applications.</SheetDescription>
          </SheetHeader>
          <Details salonId={salonId} thread={thread} firstName={firstName} />
        </SheetContent>
      </Sheet>
    </>
  );
}

/** A line just above the composer: that it's closed, or that they withdrew. */
function Bar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-muted/50 px-4 py-2 text-sm">
      {children}
    </div>
  );
}

/**
 * Who they are, how to reach them, their checks and their applications to the salon, each with
 * its stage to change. From the thread itself: no profile view is counted (D-43).
 */
function Details({
  salonId,
  thread,
  firstName,
}: {
  salonId: string;
  thread: Thread;
  firstName: string;
}) {
  const person = thread.candidate;
  // The conversation is about their latest application; the others are a line under it.
  const [latest, ...others] = thread.applications;
  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-col items-center gap-2 pt-2 text-center">
        <PersonAvatar name={thread.name} photoUrl={thread.photoUrl} className="size-16" />
        <div>
          <p className="font-semibold">{thread.name || "Deleted account"}</p>
          {person?.headline && <p className="text-muted-foreground text-sm">{person.headline}</p>}
        </div>
        {person && (
          <p className="text-muted-foreground text-xs">
            {person.suburb} {person.state} · {person.yearsExperience}{" "}
            {person.yearsExperience === 1 ? "year" : "years"}
          </p>
        )}
      </div>

      {person ? (
        <div className="space-y-2">
          <Button asChild variant="outline" className="w-full">
            <Link
              to="/employer/$salonId/candidates/$id"
              params={{ salonId, id: thread.candidateId }}
            >
              View profile
            </Link>
          </Button>
          {thread.contact.phone && (
            <ContactActions
              salonId={salonId}
              candidateId={thread.candidateId}
              firstName={firstName}
              contact={{ ...thread.contact, message: false }}
            />
          )}
        </div>
      ) : (
        <p className="text-center text-muted-foreground text-sm">
          You can't see {firstName}'s profile any more.
        </p>
      )}

      <DetailSection title="Checks">
        <Checks applicant={{ verification: thread.verification }} long />
      </DetailSection>

      {person && (
        <DetailSection title="About">
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs">Roles</dt>
              <dd>{person.roles.map(roleLabel).join(", ") || "Not given"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Work rights</dt>
              <dd>{rightToWorkLabel(person.rightToWork)}</dd>
            </div>
          </dl>
        </DetailSection>
      )}

      <DetailSection title={latest ? "Applied for" : "Application"}>
        {latest ? (
          <div className="space-y-2 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  to="/employer/$salonId/applications/$id"
                  params={{ salonId, id: latest.id }}
                  className="font-medium hover:underline"
                >
                  {latest.jobTitle}
                </Link>
                <p className="text-muted-foreground text-xs">Applied {ago(latest.createdAt)}</p>
              </div>
              <StageBadge status={latest.status} />
            </div>
            {latest.coverNote && (
              <p className="line-clamp-6 whitespace-pre-line text-muted-foreground">
                {latest.coverNote}
              </p>
            )}
            {others.length > 0 && (
              <p className="text-muted-foreground text-xs">
                Also applied for{" "}
                {others.map((other, i) => (
                  <span key={other.id}>
                    {i > 0 && ", "}
                    <Link
                      to="/employer/$salonId/applications/$id"
                      params={{ salonId, id: other.id }}
                      className="underline"
                    >
                      {other.jobTitle}
                    </Link>
                  </span>
                ))}
                .
              </p>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Hasn't applied to you.</p>
        )}
      </DetailSection>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">{title}</h3>
      {children}
    </section>
  );
}

/** Closes or reopens the conversation (D-51), then reloads it. Closing can be undone at once. */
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
  return { pending, run };
}
