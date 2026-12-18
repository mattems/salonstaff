import { verificationScoreParts } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Progress } from "@salonstaff/ui/components/progress";
import { cn } from "@salonstaff/ui/lib/utils";
import type { CSSProperties } from "react";
import type { components } from "@/lib/api/schema";

export type Verification = NonNullable<components["schemas"]["AdminVerification"]>;

/** The score's parts (D-41), each with its points and whether it's passed. */
export const partsOf = (v: Verification) =>
  verificationScoreParts({
    mobile: v.mobile,
    email: v.email,
    identity: v.identity,
    rightToWork: v.right_to_work,
    qualification: v.qualification,
  });

/** Red at 0, through amber, to green at 100. */
export const scoreColour = (score: number) =>
  `oklch(0.66 0.19 ${25 + (Math.min(Math.max(score, 0), 100) / 100) * 120})`;

/** A score out of 100 as a bar, red to green: how full and how green reads at a glance. */
function Bar(props: { score: number; className: string }) {
  return (
    <Progress
      value={props.score}
      aria-label={`Verification score ${props.score} of 100`}
      className={cn("[&>[data-slot=progress-indicator]]:bg-(--score-colour)", props.className)}
      style={{ "--score-colour": scoreColour(props.score) } as CSSProperties}
    />
  );
}

/** The score as a bar and its number, for a list. */
export function ScoreBar(props: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <Bar score={props.score} className="h-2 w-20" />
      <span className="w-7 text-right font-medium tabular-nums">{props.score}</span>
    </div>
  );
}

/** A job seeker's verification score out of 100, and what it's made of: passed parts filled in. */
export function VerificationScore(props: { verification: Verification }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        <span className="text-2xl font-semibold tabular-nums">{props.verification.score}</span>
        <span className="text-muted-foreground"> of 100</span>
      </p>
      <Bar score={props.verification.score} className="h-2 max-w-sm" />
      <ul className="flex flex-wrap gap-1" aria-label="What the score counts">
        {partsOf(props.verification).map((part) => (
          <li key={part.part}>
            <Badge
              variant={part.passed ? "default" : "outline"}
              title={part.passed ? "Passed" : "Not yet"}
            >
              {part.label} {part.points}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
