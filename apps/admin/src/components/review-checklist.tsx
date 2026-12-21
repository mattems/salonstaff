import type { VevoVerdict } from "@salonstaff/shared";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import { Label } from "@salonstaff/ui/components/label";
import { Circle, CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";
import { type VevoCheck, vevoOf } from "@/components/vevo-name";
import { formatDate } from "@/lib/format";

type Item = { state: VevoVerdict; label: ReactNode };

/** What a check needs to say what staff should look at. */
export type ReviewCheck = VevoCheck & { kind: string };

/** A day (`2026-12-18`) as `18 Dec 2026`, the same wherever the browser is. */
const day = (iso: string) => formatDate(`${iso}T12:00:00Z`);

/**
 * What to look at before deciding a check, as ticks, crosses and circles to tick off yourself:
 * what we know already passed or failed, and what's left to see in the email or certificate.
 */
export function checklistOf(check: ReviewCheck): Item[] {
  const theirs = <strong className="font-medium">{check.person.name || "no name"}</strong>;
  const vevo = vevoOf(check);
  if (vevo) {
    const { name, checked, visa, work } = vevo;
    const theName = <strong className="font-medium">{name.name}</strong>;
    const conditions = work.conditions.length > 0 ? `: ${work.conditions.join(", ")}` : "";
    return [
      { state: "passed", label: "Sent by Home Affairs" },
      ...(checked
        ? [
            {
              state: checked.verdict,
              label:
                checked.verdict === "passed"
                  ? `Checked in VEVO ${day(checked.on)}`
                  : `Checked in VEVO ${day(checked.on)}: too old, ask for a new one`,
            },
          ]
        : []),
      {
        state: name.verdict,
        label:
          name.verdict === "look" ? (
            <>Name is {theirs}</>
          ) : name.verdict === "passed" ? (
            <>Name matches: {theName}</>
          ) : (
            <>
              Name is {theName}, not {theirs}
            </>
          ),
      },
      {
        state: visa.verdict,
        label:
          visa.verdict === "look"
            ? "Visa is current"
            : visa.verdict === "passed"
              ? visa.expiresOn
                ? `Visa in effect until ${day(visa.expiresOn)}`
                : `Visa in effect${visa.stay && /indefinite/i.test(visa.stay) ? ", no end date" : ""}`
              : visa.expired && visa.expiresOn
                ? `Visa expired ${day(visa.expiresOn)}`
                : `Visa status: ${visa.status}`,
      },
      {
        state: work.verdict,
        label:
          work.work === "unlimited"
            ? "Unlimited work rights"
            : work.work === "none"
              ? `No work rights${conditions}`
              : work.work === "limited"
                ? `Limited work rights${conditions}: check they suit`
                : "Lets them work (full, or limited)",
      },
    ];
  }
  if (check.kind === "identity") {
    // Photos of their ID and a selfie holding it (D-80): everything is yours to see.
    return [
      { state: "look", label: <>Name on the ID is {theirs} (a shortened first name is fine)</> },
      { state: "look", label: "The selfie is the same person as the ID's photo" },
      { state: "look", label: "They're holding the same ID in the selfie" },
      { state: "look", label: "A driver licence, passport or photo card, not expired" },
      { state: "look", label: "They're 16 or older" },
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

/** Whether staff tick an item before approving: everything that hasn't passed already. */
export const needsTick = (item: Item) => item.state !== "passed";

/**
 * Whether a check can be approved: every item that needs a tick has one. A crossed item can be
 * ticked too, when staff have looked and it's right anyway (a name shortened in VEVO, say).
 */
export const allTicked = (items: Item[], ticked: readonly boolean[]) =>
  items.every((item, index) => !needsTick(item) || ticked[index] === true);

/**
 * The checklist: a tick for passed, a red cross for failed, an empty circle for yours to check.
 * With `onTick`, deciding a check: what hasn't passed is a box staff tick once they've checked it.
 */
export function ReviewChecklist(props: {
  check: ReviewCheck;
  ticked?: readonly boolean[];
  onTick?: (index: number, ticked: boolean) => void;
}) {
  const { onTick, ticked = [] } = props;
  return (
    <ul className="flex flex-col gap-2 text-sm" aria-label="What to check">
      {checklistOf(props.check).map((item, index) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, never reordered.
          key={index}
          className={`flex items-center gap-2 ${item.state === "failed" ? "text-destructive" : ""}`}
        >
          {onTick && needsTick(item) ? (
            <>
              <Checkbox
                id={`check-item-${index}`}
                checked={ticked[index] === true}
                onCheckedChange={(value) => onTick(index, value === true)}
              />
              <Label htmlFor={`check-item-${index}`} className="leading-snug font-normal">
                <span className="sr-only">{SAID[item.state]}:</span>
                {item.label}
              </Label>
            </>
          ) : (
            <>
              {ICONS[item.state]}
              <span className="sr-only">{SAID[item.state]}:</span>
              <span>{item.label}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
