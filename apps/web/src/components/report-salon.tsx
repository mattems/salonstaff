/**
 * Reporting a salon's messages to Salon Staff (D-28), from a conversation in the job seeker's inbox.
 * Blocking the salon is ticked by default. Plain shadcn Dialog.
 */
import { reportReasonsFor } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@salonstaff/ui/components/dialog";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import { Textarea } from "@salonstaff/ui/components/textarea";
import { useId, useState } from "react";
import { api, errorMessage, unwrap } from "@/lib/api";
import { FormMessage } from "./form";

const REASONS = reportReasonsFor("messages");
/** What the API takes for a report of messages. */
type Reason = "spam" | "scam" | "harassment" | "discrimination" | "not_a_job" | "other";

export function ReportSalonDialog({
  open,
  onOpenChange,
  conversationId,
  salonName,
  blocked,
  onReported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string;
  salonName: string;
  /** Already blocked: the block box isn't offered. */
  blocked: boolean;
  onReported: (message: string) => Promise<void>;
}) {
  const id = useId();
  const [reason, setReason] = useState<Reason | "">("");
  const [note, setNote] = useState("");
  const [block, setBlock] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const needsNote = reason === "other" && note.trim().length < 3;

  async function send() {
    if (!reason || needsNote) return;
    setPending(true);
    setError(null);
    try {
      const result = unwrap(
        await api.POST("/v1/me/conversations/{id}/report", {
          params: { path: { id: conversationId } },
          body: { reason, note: note.trim(), block: block && !blocked },
        }),
      );
      onOpenChange(false);
      setReason("");
      setNote("");
      await onReported(
        result.blocked
          ? `Thanks for telling us. We'll look into it. ${salonName} can't message you or see your number now.`
          : "Thanks for telling us. We'll look into it.",
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {salonName}</DialogTitle>
          <DialogDescription>
            Tell us what's wrong with their messages. We'll see your last messages with them. They
            won't know it was you.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <RadioGroup
            value={reason}
            onValueChange={(value) => setReason(value as Reason)}
            className="gap-2"
          >
            {REASONS.map((option) => (
              <Label
                key={option.value}
                htmlFor={`${id}-${option.value}`}
                className="flex items-center gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary"
              >
                <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
                {option.label}
              </Label>
            ))}
          </RadioGroup>
          <div className="space-y-2">
            <Label htmlFor={`${id}-note`}>
              {reason === "other" ? "What happened" : "What happened (optional)"}
            </Label>
            <Textarea
              id={`${id}-note`}
              value={note}
              maxLength={1000}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          {blocked ? null : (
            <Label
              htmlFor={`${id}-block`}
              className="flex items-start gap-3 font-normal leading-snug"
            >
              <Checkbox
                id={`${id}-block`}
                checked={block}
                onCheckedChange={(checked) => setBlock(checked === true)}
                className="mt-0.5"
              />
              <span>
                Block {salonName}. They won't be able to message you or see your number, even if you
                applied.
              </span>
            </Label>
          )}
          <FormMessage message={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={send} disabled={!reason || needsNote || pending}>
            Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
