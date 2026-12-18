import { Circle, CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";
import { type VevoCheck, vevoName } from "@/components/vevo-name";

type Item = { state: "passed" | "failed" | "look"; label: ReactNode };

/** What a check needs to say what staff should look at. */
export type ReviewCheck = VevoCheck & { kind: string };

/**
 * What to look at before deciding a check, as ticks, crosses and circles to tick off yourself:
 * what we know already passed or failed, and what's left to see in the email or certificate.
 */
export function checklistOf(check: ReviewCheck): Item[] {
  const theirs = <strong className="font-medium">{check.person.name || "no name"}</strong>;
  if (check.provider === "my_vevo") {
    const vevo = vevoName(check);
    const theName = vevo?.name ? <strong className="font-medium">{vevo.name}</strong> : null;
    return [
      { state: "passed", label: "Sent by Home Affairs" },
      !theName
        ? { state: "look", label: <>Name is {theirs}</> }
        : vevo?.matches
          ? { state: "passed", label: <>Name matches: {theName}</> }
          : {
              state: "failed",
              label: (
                <>
                  Name is {theName}, not {theirs}
                </>
              ),
            },
      { state: "look", label: "Visa is current" },
      { state: "look", label: "Lets them work (full, or limited)" },
    ];
  }
  if (check.kind === "right_to_work") {
    const { basis } = (check.details ?? {}) as { basis?: unknown };
    // Sent before My VEVO: a grant number to look up (D-08).
    if (basis === "visa") {
      return [
        { state: "look", label: "Grant number found in VEVO (not found: reject, Other)" },
        { state: "look", label: "Lets them work (full, or limited)" },
      ];
    }
    return [{ state: "passed", label: "Declared, with their Australian or NZ mobile" }];
  }
  return [
    { state: "look", label: <>Name on the certificate is {theirs}</> },
    { state: "look", label: "It's the qualification they named" },
  ];
}

const ICONS = {
  passed: <CircleCheck className="size-4 shrink-0 text-green-600 dark:text-green-500" />,
  failed: <CircleX className="size-4 shrink-0 text-destructive" />,
  look: <Circle className="size-4 shrink-0 text-muted-foreground" />,
};
const SAID = { passed: "Passed", failed: "Failed", look: "To check" };

/** The checklist: a tick for passed, a red cross for failed, an empty circle for yours to check. */
export function ReviewChecklist(props: { check: ReviewCheck }) {
  return (
    <ul className="flex flex-col gap-2 text-sm" aria-label="What to check">
      {checklistOf(props.check).map((item, index) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, never reordered.
          key={index}
          className={`flex items-center gap-2 ${item.state === "failed" ? "text-destructive" : ""}`}
        >
          {ICONS[item.state]}
          <span className="sr-only">{SAID[item.state]}:</span>
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
