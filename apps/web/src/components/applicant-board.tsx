/**
 * The Applicants page as a board (D-17): a column for each stage, and applicants dragged between
 * them to move them along. Clicking one opens it beside the board, as in the list.
 */
import { SALON_APPLICATION_STATUSES } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { useState } from "react";
import {
  type Applicant,
  Checks,
  experienceOf,
  nameOf,
  needsLabel,
  type PendingMove,
  StageBadge,
  type Status,
  statusOf,
} from "@/components/applicant-bits";
import { PersonAvatar } from "@/components/person-avatar";
import { ago } from "@/lib/format";

export function ApplicantBoard({
  items,
  showJob,
  onOpen,
  onMove,
}: {
  items: Applicant[];
  showJob: boolean;
  onOpen: (id: string) => void;
  onMove: (move: PendingMove) => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<Status | null>(null);

  function drop(to: Status) {
    const applicant = items.find((a) => a.id === dragging);
    setDragging(null);
    setOver(null);
    if (applicant && statusOf(applicant) !== to) onMove({ applicants: [applicant], to });
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {SALON_APPLICATION_STATUSES.map(({ value }) => {
        const column = items.filter((a) => a.status === value);
        return (
          <section
            key={value}
            aria-label={value}
            onDragOver={(event) => {
              if (!dragging) return;
              event.preventDefault();
              setOver(value);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              drop(value);
            }}
            className={cn(
              "flex min-h-64 w-64 shrink-0 flex-col gap-2 rounded-lg bg-muted p-2",
              over === value && "outline-2 outline-primary outline-dashed -outline-offset-2",
            )}
          >
            <h3 className="flex items-center gap-2 px-1 pt-1 font-medium text-sm">
              <StageBadge status={value} />
              <span className="ml-auto text-muted-foreground">{column.length}</span>
            </h3>
            {column.map((applicant) => {
              const needs = needsLabel(applicant);
              return (
                <button
                  key={applicant.id}
                  type="button"
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", applicant.id);
                    setDragging(applicant.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  onClick={() => onOpen(applicant.id)}
                  className={cn(
                    "cursor-grab space-y-2 rounded-md border bg-background p-2 text-left text-sm shadow-xs hover:border-ring active:cursor-grabbing",
                    dragging === applicant.id && "opacity-50",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <PersonAvatar
                      name={nameOf(applicant)}
                      photoUrl={applicant.candidate?.photoUrl}
                      className="size-7"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{nameOf(applicant)}</p>
                      <p className="truncate text-muted-foreground text-xs">
                        {showJob ? applicant.job.title : applicant.candidate?.headline}
                        {applicant.candidate &&
                          ` · ${experienceOf(applicant.candidate.yearsExperience)}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Checks applicant={applicant} />
                    <span
                      className={cn(
                        "truncate text-xs",
                        needs ? "font-medium text-primary" : "text-muted-foreground",
                      )}
                    >
                      {needs ?? ago(applicant.createdAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
