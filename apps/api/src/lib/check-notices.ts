import type { Notice, NoticeContext } from "./notify";
import { appUrl } from "./notify";

/** What a check staff decide is called in a notice to the person. */
export const KIND_NAMES = {
  identity: "ID",
  right_to_work: "right to work",
  qualification: "qualification",
} as const;

/**
 * Telling someone their check was decided: by staff, or a VEVO email that approved itself (D-78).
 * A fail says why (`note`) and how to send it again.
 */
export function checkDecidedNotice(
  c: NoticeContext,
  checkKind: string,
  decision: "verified" | "failed",
  note?: string | null,
): Notice {
  const kind = KIND_NAMES[checkKind as keyof typeof KIND_NAMES] ?? "check";
  return decision === "verified"
    ? {
        topic: "account",
        subject: `Your ${kind} is verified`,
        title: `Your ${kind} is verified`,
        body: "Salons will see it on your profile when you apply.",
        action: "See your checks",
        url: appUrl(c, "/account/verify"),
      }
    : {
        topic: "account",
        subject: `We couldn't verify your ${kind}`,
        title: `We couldn't verify your ${kind}`,
        body: `${note ?? ""} You can send it again from your account.`.trim(),
        action: "Try again",
        url: appUrl(c, "/account/verify"),
      };
}
