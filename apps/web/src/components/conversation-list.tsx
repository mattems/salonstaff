/**
 * A list of conversations (D-19): the job seeker's Inbox, and a salon's Messages. Each row is a link
 * the page draws, as the two live at different addresses.
 */
import { Badge } from "@salonstaff/ui/components/badge";
import { Card } from "@salonstaff/ui/components/card";
import { cn } from "@salonstaff/ui/lib/utils";
import type { ReactNode } from "react";
import { noteLine } from "@/components/conversation";
import type { Schemas } from "@/lib/api";
import { ago } from "@/lib/format";

export interface ConversationRow {
  key: string;
  title: string;
  /** A line under the title, e.g. which salon, when they're from several. */
  subtitle?: string | undefined;
  /** Their picture, drawn before the title (D-31). */
  picture?: ReactNode;
  /** A word after the title: "Closed". */
  tag?: string | undefined;
  lastMessage: Schemas["Message"] | null;
  lastMessageAt: string;
  unread: number;
  /** Draws the row's link around its content. */
  link: (props: {
    className: string;
    children: ReactNode;
    "aria-current"?: "page";
    "data-slot": string;
  }) => ReactNode;
}

/** What the last message said, from the reader's side. */
function preview(message: Schemas["Message"] | null, me: "salon" | "seeker") {
  if (!message) return "";
  if (message.kind !== "text") return noteLine(message, me);
  return `${message.from === me ? "You: " : ""}${message.body}`;
}

export function ConversationList({
  rows,
  selected,
  me,
  className,
  pane = false,
}: {
  rows: ConversationRow[];
  selected: string | undefined;
  me: "salon" | "seeker";
  className?: string;
  /** A plain list filling its pane, with no card around it. */
  pane?: boolean;
}) {
  const list = (
    <ul className={cn("divide-y", pane && "border-b")}>
      {rows.map((row) => (
        <li key={row.key}>
          {row.link({
            "data-slot": "conversation-row",
            // The one open is the page you're on; the salon area colours it as its sidebar does.
            "aria-current": row.key === selected ? "page" : undefined,
            className: cn(
              "flex gap-3 px-4 py-3 text-sm hover:bg-muted",
              row.key === selected && "bg-muted",
            ),
            children: (
              <>
                {row.picture}
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn("truncate", row.unread > 0 && "font-semibold")}>
                        {row.title}
                      </span>
                      {row.tag && (
                        <Badge variant="outline" className="shrink-0">
                          {row.tag}
                        </Badge>
                      )}
                    </span>
                    <span className="shrink-0 text-muted-foreground text-xs">
                      {ago(row.lastMessageAt)}
                    </span>
                  </span>
                  {row.subtitle && (
                    <span className="block truncate text-muted-foreground text-xs">
                      {row.subtitle}
                    </span>
                  )}
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        row.unread > 0 ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {preview(row.lastMessage, me)}
                    </span>
                    {row.unread > 0 && (
                      <Badge className="h-5 min-w-5 shrink-0 px-1 tabular-nums">
                        {row.unread}
                        <span className="sr-only"> unread</span>
                      </Badge>
                    )}
                  </span>
                </span>
              </>
            ),
          })}
        </li>
      ))}
    </ul>
  );
  if (pane) return <div className={className}>{list}</div>;
  return <Card className={cn("h-fit py-0", className)}>{list}</Card>;
}
