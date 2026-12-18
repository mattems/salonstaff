import { verificationScoreParts } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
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

/** A job seeker's verification score out of 100, and what it's made of: passed parts filled in. */
export function VerificationScore(props: { verification: Verification }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        <span className="text-2xl font-semibold tabular-nums">{props.verification.score}</span>
        <span className="text-muted-foreground"> of 100</span>
      </p>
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
