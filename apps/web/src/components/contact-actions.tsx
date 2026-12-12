/**
 * How a salon's team gets in touch with a job seeker (D-13, D-19): a message in their conversation
 * (the Messages page), and their mobile, shown on request. Both show in the conversation, so they
 * know who got in touch. A salon we haven't checked yet sees no numbers (D-62).
 */
import { Button } from "@salonstaff/ui/components/button";
import { Link } from "@tanstack/react-router";
import { MessageSquare, Phone } from "lucide-react";
import { cloneElement, type ReactElement, useState } from "react";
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
}: {
  salonId: string;
  candidateId: string;
  firstName: string;
  contact: Schemas["ContactOptions"];
  /** Without it, the site's plain buttons. */
  look?: ContactLook;
}) {
  const [phone, setPhone] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const muted = look?.muted ?? "text-muted-foreground";

  if (!contact.message && !contact.phone && !contact.phoneAfterCheck) {
    return <p className={`${muted} text-sm`}>You can't contact this person.</p>;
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
          <Action look={look}>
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
            <Action look={look} outline>
              <a href={`tel:${phone}`}>
                <Phone className="size-4" aria-hidden />
                Call {localMobile(phone)}
              </a>
            </Action>
          ) : (
            <Action look={look} outline>
              <button type="button" disabled={revealing} onClick={reveal}>
                <Phone className="size-4" aria-hidden />
                Show number
              </button>
            </Action>
          ))}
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
  outline = false,
  children,
}: {
  look?: ContactLook;
  outline?: boolean;
  children: ReactElement<{ className?: string }>;
}) {
  if (!look) {
    return (
      <Button asChild variant={outline ? "outline" : "default"}>
        {children}
      </Button>
    );
  }
  return cloneElement(children, { className: outline ? look.outline : look.solid });
}
