/** Pieces of the salon's pages: the salon and job forms, status banners, what they can publish. */
import {
  AU_STATES,
  EMPLOYMENT_TYPES,
  formatAbn,
  jobInputSchema,
  offeredRoles,
  PAY_PERIODS,
  payPathOf,
  salonSchema,
} from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Checkbox } from "@salonstaff/ui/components/checkbox";
import { Label } from "@salonstaff/ui/components/label";
import { type ReactNode, useId, useState } from "react";
import type { z } from "zod";
import type { Schemas } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useJobRoles } from "@/lib/job-roles";
import {
  CheckboxField,
  CheckboxGroup,
  type FieldErrors,
  formList,
  formText,
  parse,
  SelectField,
  TextAreaField,
  TextField,
} from "./form";
import { Notice } from "./page";
import { RichTextField } from "./rich-text";

type Salon = Schemas["MySalon"];

export function SalonStatusBanner({
  salon,
}: {
  salon: Pick<Salon, "status" | "statusReason" | "checked">;
}) {
  if (salon.status === "active") {
    if (salon.checked) return null;
    // D-62: its jobs go live at once; numbers and reaching out wait for our check.
    return (
      <Notice title="We're checking your salon">
        Your jobs go live as soon as you post them. Until we've checked that you run the salon,
        usually within a working day of your first job, you can read and answer applications but
        won't see applicants' numbers or be able to contact people who haven't applied.
      </Notice>
    );
  }
  return (
    <Notice
      tone="destructive"
      title={
        salon.status === "suspended" ? "Your salon is suspended" : "Your salon has been removed"
      }
    >
      {salon.statusReason && <p>{salon.statusReason}</p>}
      <p>Your jobs are hidden. Email support@salonstaff.com.au to sort it out.</p>
    </Notice>
  );
}

/**
 * What publishing a job comes to for you at this salon (D-76): `publish` (free, or a listing the
 * business has), `pay` (Pay and publish), `ask` (ask an owner to pay) or `blocked` (suspended).
 */
export function payPath(salon: Pick<Salon, "entitlement" | "role" | "canPay">) {
  const { entitlement } = salon;
  return payPathOf(
    entitlement.ok
      ? { ok: true, via: entitlement.via ?? "free" }
      : { ok: false, reason: entitlement.reason ?? "needs_listing" },
    salon,
  );
}

/** How the salon can publish right now (D-32, D-76): the business's free period or listings. */
export function EntitlementSummary({
  salon,
}: {
  salon: Pick<Salon, "entitlement" | "role" | "canPay" | "freeUntil" | "listingCredits">;
}): ReactNode {
  const { entitlement, freeUntil, listingCredits } = salon;
  if (entitlement.via === "free") return "Posting jobs is free for now.";
  if (entitlement.via === "free_period") {
    return `Free listings until ${formatDate(freeUntil)}.`;
  }
  if (entitlement.via === "credit") {
    return `${listingCredits} listing${listingCredits === 1 ? "" : "s"} left.`;
  }
  if (entitlement.reason === "suspended") return "You can't publish while the salon is suspended.";
  return payPath(salon) === "pay"
    ? "Each job is paid for as you publish it."
    : "An owner pays for each job: ask them from the job's page.";
}

const ABN_STATUS: Record<string, string> = {
  verified: "ABN verified",
  pending: "ABN being checked",
  failed: "ABN not verified",
  not_started: "ABN not checked yet",
  requires_input: "ABN needs attention",
};

export function AbnBadge({ salon }: { salon: Pick<Salon, "abn" | "abnStatus" | "abnEntityName"> }) {
  if (!salon.abn) return null;
  return (
    <Badge
      variant={salon.abnStatus === "verified" ? "secondary" : "outline"}
      // A long business name wraps on a phone rather than being cut off.
      className="h-auto max-w-full whitespace-normal"
    >
      {ABN_STATUS[salon.abnStatus] ?? salon.abnStatus}: {formatAbn(salon.abn)}
      {salon.abnEntityName && ` (${salon.abnEntityName})`}
    </Badge>
  );
}

const STATE_OPTIONS = AU_STATES.map((state) => ({ value: state.value, label: state.value }));

export const readSalonForm = (form: FormData): z.output<typeof salonSchema> =>
  parse(salonSchema, formText(form));

export function SalonFields({
  salon,
  errors: e,
}: {
  salon?: Partial<Salon> | undefined;
  errors: FieldErrors;
}) {
  return (
    <div className="grid gap-4">
      <TextField
        label="Salon name"
        name="name"
        defaultValue={salon?.name}
        required
        error={e.name}
      />
      <TextField
        label="ABN"
        name="abn"
        inputMode="numeric"
        defaultValue={salon?.abn ?? ""}
        required
        hint="11 digits. We check it on the Australian Business Register."
        error={e.abn}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Contact name"
          name="contactName"
          defaultValue={salon?.contactName ?? ""}
          required
          error={e.contactName}
        />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          defaultValue={salon?.phone ?? ""}
          required
          error={e.phone}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Suburb"
          name="suburb"
          defaultValue={salon?.suburb}
          required
          error={e.suburb}
        />
        <SelectField
          label="State"
          name="state"
          options={STATE_OPTIONS}
          defaultValue={salon?.state ?? ""}
          placeholder="Choose"
          error={e.state}
        />
        <TextField
          label="Postcode"
          name="postcode"
          inputMode="numeric"
          maxLength={4}
          defaultValue={salon?.postcode}
          required
          error={e.postcode}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Website"
          name="website"
          type="url"
          defaultValue={salon?.website ?? ""}
          placeholder="https://"
          error={e.website}
        />
        <TextField
          label="Instagram"
          name="instagram"
          defaultValue={salon?.instagram ?? ""}
          placeholder="yoursalon"
          error={e.instagram}
        />
        <TextField
          label="TikTok"
          name="tiktok"
          defaultValue={salon?.tiktok ?? ""}
          placeholder="yoursalon"
          error={e.tiktok}
        />
      </div>
      <TextAreaField
        label="About the salon"
        name="about"
        rows={4}
        maxLength={2000}
        defaultValue={salon?.about ?? ""}
        error={e.about}
      />
    </div>
  );
}

export const readJobForm = (form: FormData): z.output<typeof jobInputSchema> =>
  parse(jobInputSchema, {
    ...formText(form),
    requireQualification: form.get("requireQualification") === "on",
    hidePay: form.get("hidePay") === "on",
    hideMinYearsExperience: form.get("hideMinYearsExperience") === "on",
    showSalonLink: form.get("showSalonLink") === "on",
    showOtherJobs: form.get("showOtherJobs") === "on",
  });

export function JobFields({
  job,
  salon,
  errors: e,
}: {
  job?: Schemas["SalonJob"] | undefined;
  /** New jobs start at the salon's own address. */
  salon?: Pick<Salon, "suburb" | "state" | "postcode"> | undefined;
  errors: FieldErrors;
}) {
  // A job keeps a role that's since been retired (D-72); new jobs get those still offered.
  const roles = offeredRoles(useJobRoles(), job ? [job.role] : []);
  return (
    <div className="grid gap-4">
      <TextField
        label="Job title"
        name="title"
        defaultValue={job?.title}
        placeholder="Senior colourist"
        required
        error={e.title}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Role"
          name="role"
          options={roles}
          defaultValue={job?.role ?? ""}
          placeholder="Choose"
          error={e.role}
        />
        <SelectField
          label="Employment type"
          name="employmentType"
          options={EMPLOYMENT_TYPES}
          defaultValue={job?.employmentType ?? ""}
          placeholder="Choose"
          error={e.employmentType}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Pay from ($)"
          name="payMin"
          type="number"
          min={0}
          step="0.01"
          defaultValue={job?.payMin ?? ""}
          error={e.payMin}
        />
        <TextField
          label="Pay to ($)"
          name="payMax"
          type="number"
          min={0}
          step="0.01"
          defaultValue={job?.payMax ?? ""}
          error={e.payMax}
        />
        <SelectField
          label="Per"
          name="payPeriod"
          options={PAY_PERIODS}
          defaultValue={job?.payPeriod ?? "hour"}
          error={e.payPeriod}
        />
      </div>
      <CheckboxField
        label="Hide the pay on the ad"
        name="hidePay"
        defaultChecked={job?.hidePay ?? false}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Suburb"
          name="suburb"
          defaultValue={job?.suburb ?? salon?.suburb}
          required
          error={e.suburb}
        />
        <SelectField
          label="State"
          name="state"
          options={STATE_OPTIONS}
          defaultValue={job?.state ?? salon?.state ?? ""}
          placeholder="Choose"
          error={e.state}
        />
        <TextField
          label="Postcode"
          name="postcode"
          inputMode="numeric"
          maxLength={4}
          defaultValue={job?.postcode ?? salon?.postcode}
          required
          error={e.postcode}
        />
      </div>
      <RichTextField
        label="About the role"
        name="description"
        defaultValue={job?.description}
        hint="The job, your team, hours and perks. No contact details: people apply here."
        error={e.description}
      />
      <RichTextField
        label="What you need (optional)"
        name="requirements"
        defaultValue={job?.requirements ?? ""}
        error={e.requirements}
      />
      <div className="grid gap-2">
        <TextField
          label="Minimum years of experience (optional)"
          name="minYearsExperience"
          type="number"
          min={1}
          max={40}
          step={1}
          className="sm:max-w-xs"
          defaultValue={job?.minYearsExperience ?? ""}
          error={e.minYearsExperience}
        />
        <CheckboxField
          label="Hide the minimum on the ad"
          name="hideMinYearsExperience"
          defaultChecked={job?.hideMinYearsExperience ?? false}
        />
      </div>
      <CheckboxField
        label="Applicants need a verified qualification"
        name="requireQualification"
        defaultChecked={job?.requireQualification ?? false}
      />
      <CheckboxField
        label="Link to your salon's page from the ad"
        name="showSalonLink"
        defaultChecked={job?.showSalonLink ?? true}
      />
      <CheckboxField
        label="Show your salon's other jobs on the ad"
        name="showOtherJobs"
        defaultChecked={job?.showOtherJobs ?? true}
      />
    </div>
  );
}

/**
 * Who on the team is emailed about new applications for a job (D-11): everyone (including people
 * who join later), or the people ticked. Read back with `readNotify`.
 */
export function NotifyFields({
  team,
  value,
}: {
  team: Schemas["TeamMember"][];
  /** The job's `notifyUserIds`: null is everyone. */
  value?: string[] | null | undefined;
}) {
  const [everyone, setEveryone] = useState(value == null);
  const id = useId();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-medium text-sm">Email new applications to</legend>
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          name="notifyEveryone"
          checked={everyone}
          onCheckedChange={(checked) => setEveryone(checked === true)}
        />
        <Label htmlFor={id} className="font-normal">
          Everyone on the team, and anyone who joins later
        </Label>
      </div>
      {!everyone && (
        <CheckboxGroup
          label="Only these people"
          name="notify"
          options={team.map((m) => ({
            value: m.userId,
            label: `${m.name || m.email || "Someone"}${m.you ? " (you)" : ""}`,
          }))}
          defaultValues={value ?? team.filter((m) => m.you).map((m) => m.userId)}
        />
      )}
    </fieldset>
  );
}

/** The job form's choice of who hears about applications: null is everyone. */
export const readNotify = (form: FormData): string[] | null =>
  form.get("notifyEveryone") ? null : formList(form, "notify");
