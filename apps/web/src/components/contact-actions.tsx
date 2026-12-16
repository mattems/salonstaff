/**
 * How a salon's team gets in touch with a job seeker (D-13, D-19): a message in their conversation
 * (the Messages page), and their mobile, shown on request. Both show in the conversation, so they
 * know who got in touch. A salon we haven't checked yet sees no numbers (D-62).
 */
import { Button } from "@salonstaff/ui/components/button";
import { Link } from "@tanstack/react-router";
import { MessageSquare, Phone } from "lucide-react";
import { cloneElement, type ReactElement, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { localMobile } from "@/components/account-security";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";

/** Class names for a page with a look of its own (the share page, D-60). */
export interface ContactLook {
  solid: string;
  outline: string;
  muted: string;
}

export function ContactActions({
  salonId,
  candidateId,
  firstName,
  contact,
  look,
  size,
  children,
}: {
  salonId: string;
  candidateId: string;
  firstName: string;
  contact: Schemas["ContactOptions"];
  /** Without it, the site's plain buttons. */
  look?: ContactLook;
  /** The site's buttons, smaller (beside the applicants list or a conversation). */
  size?: "sm";
  /** More buttons in the same row ("Full profile"). */
  children?: ReactNode;
}) {
  const [phone, setPhone] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const muted = look?.muted ?? "text-muted-foreground";

  if (!contact.message && !contact.phone && !contact.phoneAfterCheck) {
    return (
      <div className="space-y-2">
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
        <p className={`${muted} text-sm`}>You can't contact this person.</p>
      </div>
    );
  }

  async function reveal() {
    setRevealing(true);
    try {
      const result = unwrap(
        await api.POST("/v1/employer/salons/{salonId}/candidates/{userId}/phone", {
          params: { path: { salonId, userId: candidateId } },
        }),
      );
      setPhone(result.phone);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRevealing(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {contact.message && (
          <Action look={look} size={size}>
            <Link
              to="/employer/$salonId/messages"
              params={{ salonId }}
              search={{ with: candidateId }}
            >
              <MessageSquare className="size-4" aria-hidden />
              Message {firstName}
            </Link>
          </Action>
        )}
        {contact.phone &&
          (phone ? (
            <Action look={look} size={size} outline>
              <a href={`tel:${phone}`}>
                <Phone className="size-4" aria-hidden />
                Call {localMobile(phone)}
              </a>
            </Action>
          ) : (
            <Action look={look} size={size} outline>
              <button type="button" disabled={revealing} onClick={reveal}>
                <Phone className="size-4" aria-hidden />
                Show number
              </button>
            </Action>
          ))}
        {children}
      </div>
      {contact.phoneAfterCheck ? (
        <p className={`${muted} text-xs`}>
          {firstName}'s number shows once we've checked your salon, usually within a working day.
        </p>
      ) : (
        contact.phone && (
          <p className={`${muted} text-xs`}>
            {firstName} sees in their inbox that you looked at their number.
          </p>
        )
      )}
    </div>
  );
}

/** One of the buttons: the site's own, or styled by `look`. */
function Action({
  look,
  size,
  outline = false,
  children,
}: {
  look?: ContactLook;
  size?: "sm";
  outline?: boolean;
  children: ReactElement<{ className?: string }>;
}) {
  if (!look) {
    return (
      <Button asChild size={size} variant={outline ? "outline" : "default"}>
        {children}
      </Button>
    );
  }
  return cloneElement(children, { className: outline ? look.outline : look.solid });
}
