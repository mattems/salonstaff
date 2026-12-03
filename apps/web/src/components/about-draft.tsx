import { aboutDraftReadiness } from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Spinner } from "@salonstaff/ui/components/spinner";
import { Sparkles } from "lucide-react";
import { type MouseEvent, useState } from "react";
import { toast } from "sonner";
import type { MyProfile } from "@/components/account-profile";
import { ApiProblem, api, unwrap } from "@/lib/api";

/** Whether AI may write their headline and about yet (D-26), and what's left to add. */
export function aboutDraftOf(full: MyProfile) {
  return aboutDraftReadiness({
    ...full.profile,
    portfolio: full.portfolio.length,
    experience: full.experience.length,
    endorsements: full.endorsements.length,
    identityVerified: full.verification.identity === "verified",
    // Readiness never waits on the ID check, so whether it's offered changes nothing here.
    idCheckOffered: false,
  });
}

function field(form: HTMLFormElement, name: string) {
  return form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
}

/**
 * "Write with AI" for the headline and about (D-26): fills both fields from the rest of the
 * profile, for them to edit and save. Only once the profile is complete; writing them by hand
 * always works. Sits inside the Basics form.
 */
export function AboutDraft({ full }: { full: MyProfile }) {
  const { ready, missing } = aboutDraftOf(full);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);

  async function write(event: MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    const headline = field(form, "headline");
    const about = field(form, "about");
    if (
      (headline?.value.trim() || about?.value.trim()) &&
      !window.confirm(
        "This replaces your headline and about with new ones. They aren't saved until you save.",
      )
    ) {
      return;
    }
    setPending(true);
    setProblem(null);
    try {
      const draft = unwrap(await api.POST("/v1/me/profile/about-draft"));
      if (headline) headline.value = draft.headline;
      if (about) about.value = draft.about;
      setLeft(draft.remainingToday);
      toast.success("Written. Check it's right, change anything, then save.");
      headline?.focus();
    } catch (error) {
      setProblem(
        error instanceof ApiProblem
          ? [error.message, error.hint].filter(Boolean).join(". ")
          : "We couldn't reach Salon Staff. Check your connection and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  if (!ready) {
    return (
      <p className="text-muted-foreground text-sm">
        Finish your profile and AI can write these for you. Still to add:{" "}
        {missing.map((m) => m.label.toLowerCase()).join(", ")}.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={write} disabled={pending}>
          {pending ? <Spinner /> : <Sparkles />}
          Write with AI
        </Button>
        <span className="text-muted-foreground text-xs">
          From your profile. You can change it before saving.
          {left !== null && ` ${left} more today.`}
        </span>
      </div>
      {problem && <p className="text-destructive text-sm">{problem}</p>}
    </div>
  );
}
