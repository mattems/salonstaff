/**
 * Applying and saving on a job ad (D-63). What it offers comes from the API's `viewer` for this
 * job: `canApply`, or a `blocker` with a `reason`, so new rules on the API (D-08) show up here
 * without changes. Known blockers get a direct next step; any other shows its reason.
 *
 * The card sits beside the ad; on a phone the main action is in a bar along the bottom too. Apply
 * now opens the dialog with the cover note and the work rights tick.
 */
import { applySchema, type JobRole, jobsLandingPath } from "@salonstaff/shared";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@salonstaff/ui/components/dialog";
import { cn } from "@salonstaff/ui/lib/utils";
import { Link, useRouteContext, useRouter } from "@tanstack/react-router";
import { AlertTriangle, Bookmark, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { api, errorMessage, type Schemas, unwrap } from "@/lib/api";
import { initials, roleLabel } from "@/lib/format";
import { signInPath } from "@/lib/session";
import { AppLink } from "./app-link";
import { pill } from "./brand/pill";
import { formText, parse, useAction } from "./form";

type Job = Schemas["JobDetail"];
type Viewer = Schemas["JobViewer"];

/** The next step for each reason someone can't apply. */
function nextStep(blocker: string, jobPath: string): { label: string; href: string } | null {
  switch (blocker) {
    case "login":
      return { label: "Sign in to apply", href: signInPath(jobPath, "seeker") };
    case "salon_account":
      return null;
    case "profile":
      return { label: "Make your profile", href: `/account?next=${encodeURIComponent(jobPath)}` };
    case "mobile":
      return { label: "Add your mobile", href: "/account/security" };
    case "qualification":
      return { label: "Verify now", href: "/account/verify" };
    case "applied":
      return { label: "See your applications", href: "/applications" };
    case "closed":
      return null;
    default:
      return { label: "Go to your profile", href: "/account" };
  }
}

/** Where a closed job sends people: the same role in the same state. */
function similarLink(job: Job) {
  return {
    href: jobsLandingPath({ role: job.role as JobRole, state: job.state }),
    label: `See ${roleLabel(job.role).toLowerCase()} jobs in ${job.state}`,
  };
}

/** The apply card, the phone's bar and the dialog, sharing whether you've applied or saved. */
export function useApply(job: Job, viewer: Viewer | null) {
  const [applied, setApplied] = useState(viewer?.applied ?? false);
  const [applicationId, setApplicationId] = useState(viewer?.applicationId ?? null);
  const [saved, setSaved] = useState(viewer?.saved ?? false);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState(false);
  const router = useRouter();

  async function toggleSave() {
    setSaving(true);
    try {
      const options = { params: { path: { id: job.id } } };
      const result = unwrap(
        saved
          ? await api.DELETE("/v1/jobs/{id}/save", options)
          : await api.POST("/v1/jobs/{id}/save", options),
      );
      setSaved(result.saved);
      toast.success(result.saved ? "Saved" : "Removed from saved jobs");
      void router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return {
    job,
    viewer,
    applied,
    applicationId,
    saved,
    saving,
    toggleSave,
    dialog,
    setDialog,
    onApplied: (id: string | null) => {
      setApplied(true);
      setApplicationId(id);
      setDialog(false);
    },
  };
}

export type ApplyState = ReturnType<typeof useApply>;

/** What the viewer can do now, in the order the card checks it. */
function stage(state: ApplyState) {
  const { job, viewer, applied } = state;
  if (viewer?.blocker === "salon_account") return "none" as const;
  if (applied) return "applied" as const;
  if (job.closed) return "closed" as const;
  if (!viewer) return "signedOut" as const;
  if (viewer.canApply) return "canApply" as const;
  return "blocked" as const;
}

const cardTitle = "font-bold text-xl leading-[26px]";

/** The card beside the ad. Nothing for a salon's account, which never applies (D-61). */
export function ApplyCard({ state }: { state: ApplyState }) {
  const { job, viewer } = state;
  const now = stage(state);
  if (now === "none") return null;
  const salon = job.salon.name;
  return (
    <div className="rounded-3xl border border-hairline bg-white p-6">
      {now === "canApply" && (
        <>
          <h2 className={cardTitle}>Apply for this job</h2>
          <p className="mt-2 text-[15px] text-stone-600">
            {salon} sees your profile, your work and your checks, with a note from you.
          </p>
          <button
            type="button"
            onClick={() => state.setDialog(true)}
            className={cn(pill("light", "solid", "lg"), "mt-5 w-full")}
          >
            Apply now
          </button>
          <SaveButton state={state} className="mt-2 w-full" />
        </>
      )}
      {now === "signedOut" && (
        <>
          <h2 className={cardTitle}>Apply for this job</h2>
          <p className="mt-2 text-[15px] text-stone-600">
            Sign in with your mobile to apply. New here? It makes your free profile, and {salon}{" "}
            sees it with your application.
          </p>
          <Link
            to="/sign-in"
            search={{ as: "seeker", next: job.path }}
            className={cn(pill("light", "solid", "lg"), "mt-5 w-full")}
          >
            Sign in to apply
          </Link>
        </>
      )}
      {now === "blocked" && viewer && <Blocked job={job} viewer={viewer} state={state} />}
      {now === "applied" && (
        <>
          <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 24 24" className="size-7 shrink-0" aria-hidden>
              <circle cx="12" cy="12" r="11" className="fill-green-100" />
              <path
                d="M7.5 12.3l3 3 6-6.3"
                fill="none"
                className="stroke-green-700"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <h2 className={cardTitle}>You’ve applied</h2>
          </div>
          <p className="mt-2 text-[15px] text-stone-600">
            You’ll hear here and in the app when {salon} replies.
          </p>
          <AppLink
            href={state.applicationId ? `/applications/${state.applicationId}` : "/applications"}
            className={cn(pill("light", "brand", "lg"), "mt-5 w-full")}
          >
            View your application
          </AppLink>
        </>
      )}
      {now === "closed" && (
        <>
          <h2 className={cardTitle}>This job has closed</h2>
          <p className="mt-2 text-[15px] text-stone-600">
            {salon} isn’t taking applications for it any more.
          </p>
          <AppLink
            preload
            href={similarLink(job).href}
            className={cn(
              pill("light", "outline", "lg"),
              "mt-5 w-full whitespace-normal text-center",
            )}
          >
            {similarLink(job).label}
          </AppLink>
        </>
      )}
    </div>
  );
}

function Blocked({ job, viewer, state }: { job: Job; viewer: Viewer; state: ApplyState }) {
  const step = viewer.blocker ? nextStep(viewer.blocker, job.path) : null;
  return (
    <>
      <h2 className={cardTitle}>Apply for this job</h2>
      {viewer.reason && (
        <div className="mt-3 flex gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-sm leading-[1.45]">
          <AlertTriangle className="mt-px size-[18px] shrink-0 text-amber-700" aria-hidden />
          <p>{viewer.reason}</p>
        </div>
      )}
      {step && (
        <AppLink href={step.href} className={cn(pill("light", "solid", "lg"), "mt-4 w-full")}>
          {step.label}
        </AppLink>
      )}
      <SaveButton state={state} className="mt-2 w-full" />
    </>
  );
}

function SaveButton({ state, className }: { state: ApplyState; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => void state.toggleSave()}
      disabled={state.saving}
      aria-pressed={state.saved}
      className={cn(pill("light", "soft", "md"), className)}
    >
      <Bookmark className={cn("size-4", state.saved && "fill-current")} aria-hidden />
      {state.saved ? "Saved" : "Save for later"}
    </button>
  );
}

/**
 * On a phone, the main action along the bottom, whatever the card says: Apply now (and Save),
 * Sign in to apply, the next step, or your application. Nothing once the job has closed.
 */
export function ApplyBar({ state }: { state: ApplyState }) {
  const { job, viewer } = state;
  const now = stage(state);
  if (now === "none" || now === "closed") return null;
  const step = now === "blocked" && viewer?.blocker ? nextStep(viewer.blocker, job.path) : null;
  if (now === "blocked" && !step) return null;
  return (
    <>
      <div aria-hidden className="h-24 lg:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2.5 border-hairline border-t bg-bone/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        {(now === "canApply" || now === "blocked") && (
          <button
            type="button"
            onClick={() => void state.toggleSave()}
            disabled={state.saving}
            aria-pressed={state.saved}
            aria-label={state.saved ? "Saved" : "Save for later"}
            className={cn(pill("light", "soft", "lg"), "w-[52px] px-0")}
          >
            <Bookmark className={cn("size-5", state.saved && "fill-current")} aria-hidden />
          </button>
        )}
        {now === "canApply" && (
          <button
            type="button"
            onClick={() => state.setDialog(true)}
            className={cn(pill("light", "solid", "lg"), "flex-1")}
          >
            Apply now
          </button>
        )}
        {now === "signedOut" && (
          <Link
            to="/sign-in"
            search={{ as: "seeker", next: job.path }}
            className={cn(pill("light", "solid", "lg"), "flex-1")}
          >
            Sign in to apply
          </Link>
        )}
        {step && (
          <AppLink href={step.href} className={cn(pill("light", "solid", "lg"), "flex-1")}>
            {step.label}
          </AppLink>
        )}
        {now === "applied" && (
          <AppLink
            href={state.applicationId ? `/applications/${state.applicationId}` : "/applications"}
            className={cn(pill("light", "brand", "lg"), "flex-1")}
          >
            View your application
          </AppLink>
        )}
      </div>
    </>
  );
}

/** The dialog: who's applying, a cover note and the work rights tick (D-08). */
export function ApplyDialog({ state }: { state: ApplyState }) {
  const { job } = state;
  const { me } = useRouteContext({ from: "__root__" });
  const action = useAction();
  const id = useId();
  const photo = me?.profile?.photoUrl ?? me?.photoUrl;
  return (
    <Dialog open={state.dialog} onOpenChange={state.setDialog}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[92dvh] gap-0 overflow-y-auto rounded-[28px] bg-bone p-6 text-stone-900 ring-hairline sm:max-w-[520px] sm:p-7"
      >
        <DialogClose
          aria-label="Close"
          className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-bone-muted text-stone-900 hover:bg-hairline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 sm:top-6 sm:right-6"
        >
          <X className="size-4" strokeWidth={2.4} aria-hidden />
        </DialogClose>
        <DialogTitle className="pr-10 font-display font-normal text-[34px] leading-[1.1] sm:text-4xl">
          Apply to {job.salon.name}
        </DialogTitle>
        <DialogDescription className="mt-1 text-[15px] text-stone-600">
          {job.title} · {job.suburb}
        </DialogDescription>
        {me && (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-hairline bg-white px-3.5 py-3">
            {photo ? (
              <img src={photo} alt="" className="size-11 shrink-0 rounded-full object-cover" />
            ) : (
              <span
                aria-hidden
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-rose-tile font-semibold text-sm"
              >
                {initials(me.name)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{me.name}</p>
              <p className="text-[13px] text-stone-600">Your profile goes with your application</p>
            </div>
            <Link
              to="/account/preview"
              target="_blank"
              className="font-semibold text-sm text-teal hover:text-[#173c43]"
            >
              Preview
            </Link>
          </div>
        )}
        <form
          className="mt-5"
          onSubmit={action.submit(async (form) => {
            const body = parse(applySchema, {
              ...formText(form),
              confirmsWorkRights: form.get("confirmsWorkRights") === "on",
            });
            const result = unwrap(
              await api.POST("/v1/jobs/{id}/apply", { params: { path: { id: job.id } }, body }),
            );
            toast.success(`Application sent to ${job.salon.name}`);
            state.onApplied(result.id);
          })}
        >
          <label htmlFor={`${id}-note`} className="block font-semibold text-sm">
            Cover note <span className="font-normal text-stone-600">(optional)</span>
          </label>
          <textarea
            id={`${id}-note`}
            name="coverNote"
            rows={5}
            maxLength={1500}
            placeholder="A few lines about why you’d be great for this role"
            aria-invalid={action.errors.coverNote ? true : undefined}
            className="mt-2 block w-full resize-y rounded-2xl border border-hairline bg-white px-4 py-3 text-base outline-none placeholder:text-stone-500 focus-visible:border-stone-400 focus-visible:ring-3 focus-visible:ring-teal/30 aria-invalid:border-red-700"
          />
          {action.errors.coverNote && (
            <p className="mt-1.5 text-red-700 text-sm">{action.errors.coverNote}</p>
          )}
          <label className="mt-4 flex cursor-pointer items-start gap-3 text-[15px] leading-snug">
            <input
              type="checkbox"
              name="confirmsWorkRights"
              aria-invalid={action.errors.confirmsWorkRights ? true : undefined}
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-stone-900"
            />
            I live in Australia and have the right to work here
          </label>
          {action.errors.confirmsWorkRights && (
            <p className="mt-1.5 pl-8 text-red-700 text-sm">{action.errors.confirmsWorkRights}</p>
          )}
          {action.message && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-3 text-red-800 text-sm">
              {action.message}
            </p>
          )}
          <button
            type="submit"
            disabled={action.pending}
            className={cn(pill("light", "solid", "lg"), "mt-6 w-full")}
          >
            {action.pending ? "Sending…" : "Send application"}
          </button>
          <p className="mt-3 text-center text-[13px] text-stone-600">
            {job.salon.name} will see your profile and can message you.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
