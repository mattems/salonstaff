import {
  ABOUT_STYLES,
  type AboutStyle,
  aboutDraftReadiness,
  CONTACT_LIMITS,
} from "@salonstaff/shared";
import { Button } from "@salonstaff/ui/components/button";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@salonstaff/ui/components/sheet";
import { Spinner } from "@salonstaff/ui/components/spinner";
import { Sparkles } from "lucide-react";
import { type MouseEvent, useEffect, useId, useRef, useState } from "react";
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

/** "Thu 9 Dec, 3:15 pm": when they can have the next draft. */
export function draftTime(iso: string) {
  return new Date(iso).toLocaleString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * "Write with AI" for the headline and about (D-26). The button opens a sheet that says what
 * happens (what's read from the profile, that it replaces both fields and saves nothing, once
 * every 24 hours) and lets them choose a style. It fills both fields of the Basics form it sits
 * in, for them to edit and save. Until the profile is complete, the sheet lists what's still to
 * add instead; writing them by hand always works.
 */
export function AboutDraft({ full }: { full: MyProfile }) {
  const { ready, missing } = aboutDraftOf(full);
  const id = useId();
  const form = useRef<HTMLFormElement | null>(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<AboutStyle>("neutral");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // When they can have the next draft: undefined while checking, null if now.
  const [availableAt, setAvailableAt] = useState<string | null | undefined>(undefined);
  const [replaces, setReplaces] = useState(false);

  async function check() {
    try {
      const status = unwrap(await api.GET("/v1/me/profile/about-draft"));
      setAvailableAt(status.availableAt);
    } catch {
      // Writing says why if it can't.
      setAvailableAt(null);
    }
  }

  // Says under the button when they can use it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the button first shows.
  useEffect(() => {
    if (ready) void check();
  }, [ready]);

  async function show(event: MouseEvent<HTMLButtonElement>) {
    form.current = event.currentTarget.form;
    const current = form.current;
    setReplaces(
      Boolean(
        current &&
          (field(current, "headline")?.value.trim() || field(current, "about")?.value.trim()),
      ),
    );
    setProblem(null);
    setOpen(true);
    if (ready) await check();
  }

  async function write() {
    const current = form.current;
    if (!current) return;
    setPending(true);
    setProblem(null);
    try {
      const draft = unwrap(await api.POST("/v1/me/profile/about-draft", { body: { style } }));
      const headline = field(current, "headline");
      const about = field(current, "about");
      if (headline) headline.value = draft.headline;
      if (about) about.value = draft.about;
      setAvailableAt(draft.availableAt);
      setOpen(false);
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

  // The API gives a time only while it's still to come.
  const waiting = typeof availableAt === "string";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={show}
          // Used in the last 24 hours. Not before the profile's ready: the sheet says what to add.
          disabled={ready && waiting}
        >
          <Sparkles />
          Write with AI
        </Button>
        {ready && waiting && availableAt && (
          <span className="text-muted-foreground text-xs">
            You can use it again {draftTime(availableAt)}.
          </span>
        )}
      </div>
      <Sheet open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Write with AI</SheetTitle>
            <SheetDescription>
              {ready
                ? "AI writes your headline and about from what's on your profile."
                : "AI writes your headline and about from what's on your profile, so finish these first."}
            </SheetDescription>
          </SheetHeader>
          {ready ? (
            <div className="space-y-6 px-4">
              <ul className="list-disc space-y-2 pl-5 text-sm">
                <li>
                  It reads your roles, experience, skills, qualifications and what your referees
                  wrote. Never your last name, contact details, pay or work rights.
                </li>
                <li>
                  {replaces
                    ? "It replaces the headline and about you have now."
                    : "It fills in your headline and about."}{" "}
                  Nothing is saved until you check it, change anything you like and save.
                </li>
                <li>
                  You can use it once every {CONTACT_LIMITS.aboutDraftEveryHours} hours, so choose a
                  style you like.
                </li>
              </ul>
              <div className="space-y-3">
                <p className="font-medium text-sm">Writing style</p>
                <RadioGroup
                  value={style}
                  onValueChange={(value) => setStyle(value as AboutStyle)}
                  className="gap-2"
                >
                  {ABOUT_STYLES.map((option) => (
                    <Label
                      key={option.value}
                      htmlFor={`${id}-${option.value}`}
                      className="flex items-start gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary"
                    >
                      <RadioGroupItem
                        id={`${id}-${option.value}`}
                        value={option.value}
                        className="mt-0.5"
                      />
                      <span className="space-y-1">
                        <span className="block font-medium">{option.label}</span>
                        <span className="block text-muted-foreground text-sm">
                          {option.description}
                        </span>
                      </span>
                    </Label>
                  ))}
                </RadioGroup>
              </div>
              {waiting && availableAt && (
                <p className="text-muted-foreground text-sm">
                  You've used it in the last {CONTACT_LIMITS.aboutDraftEveryHours} hours. You can
                  use it again {draftTime(availableAt)}.
                </p>
              )}
              {problem && <p className="text-destructive text-sm">{problem}</p>}
            </div>
          ) : (
            <div className="space-y-3 px-4">
              <p className="font-medium text-sm">Still to add</p>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                {missing.map((m) => (
                  <li key={m.part}>{m.label}</li>
                ))}
              </ul>
            </div>
          )}
          <SheetFooter>
            {ready && (
              <Button
                type="button"
                onClick={write}
                disabled={pending || availableAt === undefined || waiting}
              >
                {pending ? <Spinner /> : <Sparkles />}
                {pending ? "Writing…" : "Write it"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {ready ? "Cancel" : "Close"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
