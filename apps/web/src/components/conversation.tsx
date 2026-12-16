/**
 * The conversation between a salon's team and a job seeker (D-19), for either side. Live while
 * it's on screen (D-18): new messages and "typing…" arrive over a WebSocket.
 */
import {
  APPLICATION_STATUSES,
  catchUpBlocker,
  LIVE_TIMING,
  type LiveConnection,
  type LiveSocket,
  openLive,
  withMessage,
} from "@salonstaff/shared";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@salonstaff/ui/components/alert-dialog";
import { Bubble, BubbleContent } from "@salonstaff/ui/components/bubble";
import { Button } from "@salonstaff/ui/components/button";
import { Card } from "@salonstaff/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@salonstaff/ui/components/dropdown-menu";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
} from "@salonstaff/ui/components/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@salonstaff/ui/components/message-scroller";
import { Spinner } from "@salonstaff/ui/components/spinner";
import { Textarea } from "@salonstaff/ui/components/textarea";
import { cn } from "@salonstaff/ui/lib/utils";
import { useMatch, useRouter } from "@tanstack/react-router";
import { ChevronDownIcon, SendIcon, SparklesIcon, Trash2Icon, ZapIcon } from "lucide-react";
import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import messageTone from "@/assets/message.wav";
import { FormMessage, useAction } from "@/components/form";
import { PersonAvatar } from "@/components/person-avatar";
import { errorMessage, type Schemas } from "@/lib/api";
import { ago } from "@/lib/format";

type ChatMessage = Schemas["Message"];
type CatchUp = Schemas["CatchUp"];

let tone: HTMLAudioElement | undefined;

/**
 * A soft pop for a message from the other side while you're looking at the conversation (its
 * push and email are skipped then, D-18). The browser may refuse until you've clicked or typed on
 * the page; then it's silently skipped.
 */
function playMessageTone() {
  tone ??= new Audio(messageTone);
  tone.currentTime = 0;
  tone.play().catch(() => {});
}

/** The socket for `path` on this site (`/api/...`): the website forwards it to the API. */
function socketFor(path: string): LiveSocket {
  const url = new URL(path, window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return new WebSocket(url) as unknown as LiveSocket;
}

/**
 * Keeps the conversation live while the tab is showing. New messages are added straight away;
 * one from the other side also reloads the page's data, which marks it read.
 */
function useLive(path: string | undefined, me: ChatMessage["from"]) {
  const router = useRouter();
  const matchId = useMatch({ strict: false, select: (match) => match.id });
  const page = useRef(matchId);
  page.current = matchId;
  const [arrived, setArrived] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  const live = useRef<LiveConnection | null>(null);

  useEffect(() => {
    if (!path) return;
    setArrived([]);
    let hideTyping: ReturnType<typeof setTimeout> | undefined;
    // The conversation first: reading it marks the other side's messages read, so the unread
    // counts in the header and tabs, reloaded next, already leave them out.
    const reread = async () => {
      await router.invalidate({ filter: (match) => match.id === page.current });
      await router.invalidate({ filter: (match) => match.id !== page.current });
    };
    const start = () => {
      live.current ??= openLive<ChatMessage>(() => socketFor(path), {
        onMessage(message) {
          setArrived((prev) => withMessage(prev, message));
          if (message.from !== me) {
            setTyping(null);
            if (message.kind === "text") playMessageTone();
            void reread();
          }
        },
        onTyping(name, from) {
          if (from === me) return;
          setTyping(name);
          clearTimeout(hideTyping);
          hideTyping = setTimeout(() => setTyping(null), LIVE_TIMING.typingShownForMs);
        },
        onReconnect: () => void reread(),
      });
    };
    const stop = () => {
      live.current?.close();
      live.current = null;
    };
    // A hidden tab isn't watching: closing it lets the other side's messages notify as usual.
    const onVisibility = () => {
      if (document.hidden) return stop();
      start();
      void reread();
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(hideTyping);
      stop();
    };
  }, [path, me, router]);

  return { arrived, typing, live };
}

export function Conversation({
  messages: loaded,
  me,
  canSend,
  sendHint,
  send,
  quickReplies = [],
  placeholder,
  emptyMessage,
  livePath,
  catchUps,
  pane = false,
  banner,
}: {
  messages: ChatMessage[];
  /** Which side is reading: their messages sit on the right. */
  me: ChatMessage["from"];
  canSend: boolean;
  sendHint: string | null;
  send: (body: string) => Promise<void>;
  quickReplies?: { label: string; text: string }[];
  placeholder: string;
  emptyMessage: string;
  /** The conversation's live socket on this site, `/api/v1/.../live`. */
  livePath?: string;
  /**
   * The salon's side: the team's catch-ups written with AI (D-30), each after the last message it
   * covers, and asking for, folding and deleting them. The page reloads after each.
   */
  catchUps?: {
    items: CatchUp[];
    ask: () => Promise<CatchUp>;
    setHidden: (id: string, hidden: boolean) => Promise<unknown>;
    remove: (id: string) => Promise<unknown>;
  };
  /** Fills the space it's given, with no card around it: the salon's Messages page. */
  pane?: boolean;
  /** Something to say just above the composer: that it's closed, or that they withdrew. */
  banner?: ReactNode;
}) {
  const router = useRouter();
  const action = useAction();
  const [draft, setDraft] = useState("");
  const composer = useRef<HTMLTextAreaElement>(null);
  const sendKeys = useSendKeys();
  const { arrived, typing, live } = useLive(livePath, me);
  const messages = arrived.reduce(withMessage, loaded);
  // Whether you were reading the newest message when the view last moved.
  const atEnd = useRef(true);
  // The catch-up asked for here last, to scroll down to it once it's in the thread.
  const [asked, setAsked] = useState<string | null>(null);
  const catching = useAction();
  // Only when it's worth it: enough said, and enough new since the last one (D-30).
  const canCatchUp =
    !!catchUps &&
    catchUpBlocker({
      messages,
      lastCovered: Math.max(0, ...catchUps.items.map((c) => c.messagesSummarised)),
    }) === null;
  // Each catch-up goes after the last message it covers (messages are never taken back).
  const catchUpsAfter = new Map<string, CatchUp[]>();
  for (const item of catchUps?.items ?? []) {
    const id = messages[Math.min(item.messagesSummarised, messages.length) - 1]?.id;
    if (id) catchUpsAfter.set(id, [...(catchUpsAfter.get(id) ?? []), item]);
  }

  function askForCatchUp() {
    if (!catchUps || !messages.length) return;
    void catching.run(async () => {
      const saved = await catchUps.ask();
      await router.invalidate();
      setAsked(saved.id);
    });
  }

  // Folding a catch-up shows at once and is saved in the background (D-30: it stays folded, for you
  // only). Nothing else on the page changes, so nothing reloads; a failed save puts it back.
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  function toggleCatchUp(item: CatchUp) {
    if (!catchUps) return;
    const hidden = !(folded[item.id] ?? item.hidden);
    setFolded((current) => ({ ...current, [item.id]: hidden }));
    catchUps.setHidden(item.id, hidden).catch((error: unknown) => {
      setFolded((current) => ({ ...current, [item.id]: !hidden }));
      toast.error(errorMessage(error));
    });
  }

  function changeCatchUp(change: Promise<unknown>) {
    void catching.run(async () => {
      await change;
      await router.invalidate();
    });
  }

  // Beside the composer: what helps you write, quick replies and a catch-up with AI.
  const tools = (
    <>
      {quickReplies.length > 0 && canSend && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="ghost">
              <ZapIcon />
              Quick replies
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-[min(28rem,calc(100vw-2rem))]">
            {quickReplies.map((reply) => (
              <DropdownMenuItem
                key={reply.label}
                onSelect={() => {
                  setDraft(reply.text);
                  composer.current?.focus();
                }}
                className="flex-col items-start gap-0.5"
              >
                <span>{reply.label}</span>
                <span className="line-clamp-3 text-muted-foreground text-xs">{reply.text}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {canCatchUp && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={askForCatchUp}
          disabled={catching.pending}
        >
          {catching.pending ? <Spinner /> : <SparklesIcon />}
          {catching.pending ? "Catching you up…" : "Catch me up"}
        </Button>
      )}
    </>
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    void action.run(async () => {
      await send(body);
      setDraft("");
      live.current?.sent();
      await router.invalidate();
    });
  }

  return (
    <Frame pane={pane}>
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <MessageScroller className="flex-1">
          <MessageScrollerViewport
            aria-label="Messages"
            onScroll={(event) => {
              const view = event.currentTarget;
              atEnd.current =
                view.scrollHeight - view.scrollTop - view.clientHeight <= AT_END_WITHIN_PX;
            }}
          >
            <MessageScrollerContent className="gap-4 p-4">
              {messages.length === 0 && (
                <p className="text-muted-foreground text-sm">{emptyMessage}</p>
              )}
              {messages.map((message, index) => {
                const about = message.about?.jobTitle;
                // Says what the conversation turned to, when it changes.
                const turned = about && about !== aboutBefore(messages, index);
                const align = message.from === me ? "end" : "start";
                return (
                  // Drawn in full: off-screen placeholders change size as they render and
                  // nudge the view off the newest message.
                  <MessageScrollerItem
                    key={message.id}
                    messageId={message.id}
                    className="[contain-intrinsic-size:none] [content-visibility:visible]"
                  >
                    {turned && (
                      <p className="pb-2 text-center text-muted-foreground text-xs">
                        About {about}
                      </p>
                    )}
                    {message.kind !== "text" ? (
                      <p className="text-center text-muted-foreground text-xs">
                        {noteLine(message, me)} · {ago(message.createdAt)}
                        {message.teamOnly && " · Only your team sees this"}
                      </p>
                    ) : (
                      <Message align={align}>
                        <MessageAvatar>
                          <PersonAvatar
                            name={message.senderName ?? ""}
                            photoUrl={message.senderPhotoUrl}
                          />
                        </MessageAvatar>
                        <MessageContent>
                          <MessageHeader>
                            {message.senderName ??
                              (message.from === "salon" ? "The salon" : "The job seeker")}{" "}
                            · {ago(message.createdAt)}
                          </MessageHeader>
                          <Bubble align={align} variant={align === "end" ? "default" : "muted"}>
                            <BubbleContent className="whitespace-pre-line">
                              {message.body}
                            </BubbleContent>
                          </Bubble>
                        </MessageContent>
                      </Message>
                    )}
                    {catchUps &&
                      catchUpsAfter
                        .get(message.id)
                        ?.map((item) => (
                          <CatchUpCard
                            key={item.id}
                            catchUp={item}
                            open={!(folded[item.id] ?? item.hidden)}
                            onToggle={() => toggleCatchUp(item)}
                            onDelete={() => changeCatchUp(catchUps.remove(item.id))}
                          />
                        ))}
                  </MessageScrollerItem>
                );
              })}
              {typing && (
                <p className="px-3 text-muted-foreground text-xs" aria-live="polite">
                  {typing} is typing…
                </p>
              )}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
          <FollowNewest
            newest={messages.at(-1)}
            typing={typing}
            me={me}
            atEnd={atEnd}
            catchUp={asked}
          />
        </MessageScroller>
      </MessageScrollerProvider>
      <div className="border-t">
        {banner}
        {canSend ? (
          <form onSubmit={submit} className="space-y-2 p-3">
            <Textarea
              ref={composer}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                live.current?.typing();
              }}
              onKeyDown={(event) => {
                // ⌘↵ or Ctrl↵ sends; ↵ alone is a new line.
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={placeholder}
              maxLength={2000}
              rows={3}
              aria-label="Message"
              className="max-h-60 resize-none"
            />
            <FormMessage message={action.message} />
            <FormMessage message={catching.message} />
            <div className="flex flex-wrap items-center gap-1">
              {tools}
              <div className="ml-auto flex items-center gap-2">
                {/* The keys that send it are in its tooltip, not on it (D-77). */}
                <Button
                  type="submit"
                  size="sm"
                  disabled={action.pending || !draft.trim()}
                  title={`Send (${sendKeys})`}
                >
                  {action.pending ? <Spinner /> : <SendIcon />}
                  Send
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-2 p-3">
            {sendHint && <p className="text-muted-foreground text-sm">{sendHint}</p>}
            <FormMessage message={catching.message} />
            <div className="ml-auto flex items-center gap-1">{tools}</div>
          </div>
        )}
      </div>
    </Frame>
  );
}

/** "⌘↵" on a Mac, "Ctrl↵" elsewhere: read after the page loads, as the server can't tell. */
function useSendKeys() {
  const [keys, setKeys] = useState("Ctrl↵");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setKeys("⌘↵");
  }, []);
  return keys;
}

/** The conversation's box: a card of its own, or the whole pane it's given. */
function Frame({ pane, children }: { pane: boolean; children: ReactNode }) {
  if (pane) return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
  return <Card className="h-[min(40rem,75vh)] gap-0 py-0">{children}</Card>;
}

/**
 * A catch-up written with AI, in the thread where it was asked for. Only the person who asked
 * sees it, and it's gone when they leave: it isn't saved or sent to the job seeker.
 */
/**
 * An AI catch-up (D-30) in the thread, after the last message it covers: a card with a purple to
 * green border (`data-catch-up` in styles.css), so it reads as the assistant's and not a message. One line along the top, all centred on it: the sparkle, "AI
 * catch-up", who asked and when, the fold, and delete.
 */
function CatchUpCard({
  catchUp,
  open,
  onToggle,
  onDelete,
}: {
  catchUp: CatchUp;
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const asker = catchUp.askedBy ? `Asked by ${catchUp.askedBy.split(" ")[0]}, ` : "";
  return (
    <section
      data-catch-up
      aria-label="AI catch-up"
      aria-live="polite"
      className="mt-4 rounded-lg text-sm"
    >
      <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <SparklesIcon className="size-4 shrink-0 text-(--ai-from)" aria-hidden />
          <span className="font-medium">AI catch-up</span>
          <span className="truncate text-muted-foreground text-xs">
            {asker}
            {ago(catchUp.createdAt)}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              !open && "-rotate-90",
            )}
          />
        </button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Delete the catch-up">
              <Trash2Icon />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this catch-up?</AlertDialogTitle>
              <AlertDialogDescription>
                It's deleted for everyone on your salon's team.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {open && (
        <div className="space-y-2 px-3 pb-3 pl-9 text-muted-foreground">
          <p className="text-foreground">{catchUp.summary}</p>
          {catchUp.points.length > 0 && (
            <ul className="list-disc space-y-1 pl-4">
              {catchUp.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
          <p className="text-xs">Only your team sees this. AI can get things wrong.</p>
        </div>
      )}
    </section>
  );
}

/** What the last real message before `index` was about (number looks aren't about anything). */
function aboutBefore(messages: ChatMessage[], index: number) {
  for (let i = index - 1; i >= 0; i--) {
    const message = messages[i];
    if (message?.kind === "text") return message.about?.jobTitle;
  }
  return undefined;
}

/** "Sam looked at your number", or "…their number" to the salon. */
/** A note in the conversation (D-51), as the side reading it says it. */
export function noteLine(message: ChatMessage, me: ChatMessage["from"]) {
  const salonSide = message.senderName ?? (me === "seeker" ? "The salon" : "Someone on your team");
  const job = message.about ? ` for ${message.about.jobTitle}` : "";
  switch (message.kind) {
    case "number_viewed":
      return `${salonSide} looked at ${me === "seeker" ? "your" : "their"} number`;
    case "status_changed": {
      const to = message.toStatus ? noteStage(message.toStatus, me) : "";
      if (me === "seeker") {
        return message.toStatus === "declined"
          ? `The salon isn't progressing your application${job}`
          : `Your application${job} moved to ${to}`;
      }
      const from = message.fromStatus ? noteStage(message.fromStatus, me) : "";
      return `${salonSide} moved the application${job} from ${from} to ${to}`;
    }
    case "withdrawn":
      return me === "seeker"
        ? `You withdrew your application${job}`
        : `${message.senderName ?? "They"} withdrew their application${job}`;
    case "closed":
      return `${salonSide} closed the conversation`;
    case "reopened":
      return `${salonSide} reopened the conversation`;
    default:
      return message.body;
  }
}

/** A stage's name in a note: the salon reads "New", the job seeker "Submitted". */
function noteStage(status: string, me: ChatMessage["from"]) {
  if (me === "salon" && status === "submitted") return "New";
  return APPLICATION_STATUSES.find((s) => s.value === status)?.label ?? status;
}

/** How close to the bottom still counts as reading the newest message. */
const AT_END_WITHIN_PX = 8;

/**
 * Keeps the newest message (and "typing…") in view: always after you send one, and when the
 * other side's arrives while you were at the bottom. Scrolled up to read, you're left there.
 * The scroller's own following stops for good after a scroll gesture that doesn't move the
 * view, so this doesn't rely on it.
 */
function FollowNewest({
  newest,
  typing,
  me,
  atEnd,
  catchUp,
}: {
  newest: ChatMessage | undefined;
  typing: string | null;
  me: ChatMessage["from"];
  atEnd: RefObject<boolean>;
  /** The catch-up asked for here last: a new one is scrolled to, as you asked for it. */
  catchUp: string | null;
}) {
  const { scrollToEnd } = useMessageScroller();
  const shown = useRef({ id: newest?.id, typing, catchUp });
  useLayoutEffect(() => {
    const arrived = newest?.id !== shown.current.id;
    const changed = arrived || typing !== shown.current.typing;
    const caughtUp = catchUp !== null && catchUp !== shown.current.catchUp;
    shown.current = { id: newest?.id, typing, catchUp };
    if ((arrived && newest?.from === me) || (changed && atEnd.current) || caughtUp) scrollToEnd();
  }, [newest, typing, me, atEnd, catchUp, scrollToEnd]);
  return null;
}
