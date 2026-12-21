/**
 * Verification (D-03): an identity check while it's offered (D-29), by photos staff check (D-80)
 * or Vericheck's page (or the local mock page, at the URL the API returns); right to work (a visa
 * by My VEVO, D-08); and qualification certificates. Only the verification IDs are kept once
 * decided.
 */
import { rightToWorkSchema, VEVO_HELP_URL } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useMyProfile } from "@/components/account-profile";
import { AppLink } from "@/components/app-link";
import {
  FormError,
  FormMessage,
  formText,
  parse,
  SelectField,
  SubmitButton,
  TextField,
  useAction,
} from "@/components/form";
import { Notice, PageHeader } from "@/components/page";
import { VerificationList } from "@/components/profile-view";
import { QualificationItem } from "@/components/qualification-check";
import { api, multipart, type Schemas, unwrap } from "@/lib/api";
import { showsIdCheck } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { privatePage } from "@/lib/seo";

type Checks = Schemas["Checks"];
type Status = Schemas["Verification"]["identity"];

export const Route = createFileRoute("/account/verify")({
  loader: async () => unwrap(await api.GET("/v1/me/checks")),
  head: () => privatePage("Verification"),
  component: Verify,
});

const STATUS: Record<Status, string> = {
  not_started: "Not started",
  pending: "In review",
  requires_input: "Needs another try",
  verified: "Verified",
  failed: "Not verified",
  expired: "Verify again",
};

function StatusBadge({ status, label }: { status: Status; label?: string | undefined }) {
  return (
    <Badge variant={status === "verified" ? "default" : "outline"}>{label ?? STATUS[status]}</Badge>
  );
}

function Verify() {
  const checks = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const v = checks.verification;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification"
        description={
          <>
            Checks salons can trust. We keep only the outcome and a verification ID, never copies of
            your documents.{" "}
            <Link to="/how-we-verify" className="underline">
              How we verify documents
            </Link>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {showsIdCheck(me.features, v.identity) &&
            (me.features.idCheckMethod === "manual" ? (
              <IdentityPhotos
                status={v.identity}
                hasProfile={me.profile !== null}
                failedReason={
                  checks.checks.find((c) => c.kind === "identity" && c.status === "failed")
                    ?.message ?? null
                }
              />
            ) : (
              <Identity status={v.identity} hasProfile={me.profile !== null} />
            ))}
          <RightToWork status={v.rightToWork} myVevoAddress={checks.myVevoAddress} />
          <Qualifications status={v.qualification} />
        </div>
        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Your verification IDs</CardTitle>
              <CardDescription>Salons see these on your applications.</CardDescription>
            </CardHeader>
            <CardContent>
              <VerificationList verification={v} />
            </CardContent>
          </Card>
          <History checks={checks.checks} />
        </aside>
      </div>
    </div>
  );
}

function CheckCard({
  title,
  description,
  status,
  statusLabel,
  children,
}: {
  title: string;
  description: string;
  status: Status;
  statusLabel?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {title} <StatusBadge status={status} label={statusLabel} />
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Identity({ status, hasProfile }: { status: Status; hasProfile: boolean }) {
  const action = useAction();
  return (
    <CheckCard
      title="Identity"
      description="A photo of your government ID and a live selfie, checked by our verification provider. The name on your ID is compared with your profile."
      status={status}
    >
      {status === "verified" ? (
        <p className="text-sm">Your identity is verified.</p>
      ) : !hasProfile ? (
        <Notice>
          Save your profile first:{" "}
          <AppLink href="/account" className="underline">
            your basics
          </AppLink>
          .
        </Notice>
      ) : status === "pending" ? (
        <p className="text-sm">We're waiting for the result. Check back in a few minutes.</p>
      ) : (
        <div className="space-y-3">
          {(status === "failed" || status === "requires_input") && (
            <p className="text-sm">The last check didn't go through. You can try again.</p>
          )}
          {status === "expired" && (
            <p className="text-sm">
              Your name changed after your ID was checked, so verify it again with the ID in your
              new name.
            </p>
          )}
          <FormMessage message={action.message} />
          <Button
            disabled={action.pending}
            onClick={() =>
              action.run(async () => {
                const { url } = unwrap(
                  await api.POST("/v1/me/checks/identity", {
                    body: { returnUrl: `${window.location.origin}/account/verify` },
                  }),
                );
                window.location.href = url;
              })
            }
          >
            Verify my identity
          </Button>
        </div>
      )}
    </CheckCard>
  );
}

/** Photos staff can open: an iPhone's HEIC photos are turned into JPGs when they're picked here. */
const ID_PHOTO_TYPES = "image/jpeg,image/png,image/webp";

/**
 * The ID check by photos (D-80): the front of their ID and a selfie holding it, for staff to
 * check against their profile. Both are deleted once staff decide.
 */
function IdentityPhotos({
  status,
  hasProfile,
  failedReason,
}: {
  status: Status;
  hasProfile: boolean;
  /** Why the last one didn't pass, as they were told. */
  failedReason: string | null;
}) {
  const router = useRouter();
  const action = useAction();
  return (
    <CheckCard
      title="Identity"
      description="A photo of your ID and a selfie holding it, checked by our team. The name on your ID is compared with your profile."
      status={status}
    >
      {status === "verified" ? (
        <p className="text-sm">Your identity is verified.</p>
      ) : !hasProfile ? (
        <Notice>
          Save your profile first:{" "}
          <AppLink href="/account" className="underline">
            your basics
          </AppLink>
          .
        </Notice>
      ) : status === "pending" ? (
        <p className="text-sm">
          We're checking your photos. You'll get an email when it's done, usually within two
          business days.
        </p>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={action.submit(async (form) => {
            for (const [field, name] of [
              ["front", "a photo of your ID"],
              ["selfie", "a selfie holding it"],
            ] as const) {
              const file = form.get(field);
              if (!(file instanceof File) || file.size === 0) {
                throw new FormError(`Choose ${name} first`);
              }
            }
            unwrap(await api.POST("/v1/me/checks/identity/photos", multipart(form)));
            toast.success("Sent. We'll check it, usually within two business days.");
            await router.invalidate();
          })}
        >
          {status === "failed" && (
            <p className="text-sm">
              {failedReason ?? "The last check didn't go through."} You can send it again.
            </p>
          )}
          {status === "expired" && (
            <p className="text-sm">
              Your name changed after your ID was checked, so verify it again with the ID in your
              new name.
            </p>
          )}
          <TextField
            label="Your ID"
            name="front"
            type="file"
            accept={ID_PHOTO_TYPES}
            hint="The front of a current driver licence, passport or photo card, the whole card in the photo. Cover the licence or card number with a finger if you like: we don't need it."
          />
          <TextField
            label="A selfie holding it"
            name="selfie"
            type="file"
            accept={ID_PHOTO_TYPES}
            hint="Hold the same ID next to your face, both clear."
          />
          <p className="text-muted-foreground text-sm">
            Only our team sees them, to check your ID. Both photos are deleted once we've decided,
            and salons never see them.
          </p>
          <FormMessage message={action.message} />
          <div>
            <SubmitButton pending={action.pending}>Send for checking</SubmitButton>
          </div>
        </form>
      )}
    </CheckCard>
  );
}

/**
 * Citizens and permanent residents send their basis for staff to check. A visa holder gets an
 * address of their own and emails their visa details to it from VEVO (D-08): no visa or passport
 * numbers here.
 */
function RightToWork({ status, myVevoAddress }: { status: Status; myVevoAddress: string | null }) {
  const router = useRouter();
  const action = useAction();
  const [basis, setBasis] = useState("citizen");
  const [changing, setChanging] = useState(false);
  const waiting = myVevoAddress !== null && status === "requires_input";
  const profile = useMyProfile()?.profile;
  return (
    <CheckCard
      title="Right to work"
      description="Salons see the outcome, never your visa details. On a visa, you email your work rights to us from VEVO, the Australian Government's visa check."
      status={status}
      statusLabel={waiting ? "Waiting for your email" : undefined}
    >
      {status === "verified" ? (
        <p className="text-sm">Your right to work is checked.</p>
      ) : status === "pending" ? (
        <p className="text-sm">We're checking it. You'll get an email when it's done.</p>
      ) : waiting && !changing ? (
        <MyVevoSteps
          address={myVevoAddress}
          name={profile ? `${profile.firstName} ${profile.lastName}` : null}
          onNotVisa={() => {
            setBasis("citizen");
            setChanging(true);
          }}
        />
      ) : (
        <form
          className="grid gap-3"
          onSubmit={action.submit(async (form) => {
            if (basis === "visa") {
              unwrap(await api.POST("/v1/me/checks/right-to-work/my-vevo"));
            } else {
              const body = parse(rightToWorkSchema, formText(form));
              unwrap(await api.POST("/v1/me/checks/right-to-work", { body }));
              toast.success("Sent for checking");
            }
            setChanging(false);
            await router.invalidate();
          })}
        >
          <SelectField
            label="I can work in Australia as"
            name="basis"
            value={basis}
            onChange={(event) => setBasis(event.target.value)}
            options={[
              { value: "citizen", label: "An Australian or NZ citizen" },
              { value: "permanent_resident", label: "A permanent resident" },
              { value: "visa", label: "A visa holder" },
            ]}
            error={action.errors.basis}
          />
          {basis === "visa" && (
            <p className="text-muted-foreground text-sm">
              We'll give you an email address of your own. You send your visa details to it from
              VEVO or the myVEVO app. We never ask for your visa or passport number.
            </p>
          )}
          <FormMessage message={action.message} />
          <div>
            <SubmitButton pending={action.pending}>
              {basis === "visa" ? "Get my address" : "Send for checking"}
            </SubmitButton>
          </div>
        </form>
      )}
    </CheckCard>
  );
}

/**
 * Where to send the VEVO email, and how. The name in it is matched with their profile's (D-08), so
 * they're told which name before they send.
 */
function MyVevoSteps({
  address,
  name,
  onNotVisa,
}: {
  address: string;
  /** Their profile's name, which the VEVO email's must match. */
  name: string | null;
  onNotVisa: () => void;
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      toast.success("Address copied", {
        description: name
          ? `The name on your visa must match your profile: ${name}.`
          : "The name on your visa must match your profile.",
      });
    } catch {
      toast.error("Couldn't copy. Select it and copy it yourself.");
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-sm">Send your visa details to this address. It's yours alone.</p>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 select-all break-all rounded-md border px-3 py-2 font-mono text-sm">
          {address}
        </p>
        <Button type="button" variant="outline" onClick={copy}>
          Copy
        </Button>
      </div>
      <p className="text-sm">
        We'll match the name in VEVO with the name on your profile
        {name ? (
          <>
            , <strong className="font-medium">{name}</strong>
          </>
        ) : null}
        . If they're different (a nickname, say),{" "}
        <Link to="/account" className="underline">
          change your profile
        </Link>{" "}
        to the name on your visa before you send it. A middle name can be left out.
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>
          Open the myVEVO app, or{" "}
          <a href={VEVO_HELP_URL} target="_blank" rel="noreferrer" className="underline">
            VEVO on the Home Affairs website
          </a>
          , and look up your visa.
        </li>
        <li>Choose Send Email, and paste this address as the recipient.</li>
        <li>We check your work rights. You'll get an email when it's done.</li>
      </ol>
      <p className="text-muted-foreground text-sm">
        We only take emails sent from VEVO by the Department of Home Affairs, and delete yours once
        we've checked it.{" "}
        <button type="button" className="underline" onClick={onNotVisa}>
          Not on a visa?
        </button>
      </p>
    </div>
  );
}

/** The same qualifications as the profile's education section, each verified on its own. */
function Qualifications({ status }: { status: Status }) {
  const full = useMyProfile();
  const education = full?.education ?? [];
  return (
    <CheckCard
      title="Qualifications"
      description="Verify each qualification on your profile with its certificate. Verified ones get a tick on your profile, and salons see the verification ID."
      status={status}
    >
      <div className="space-y-3">
        {education.length > 0 ? (
          <ul className="divide-y">
            {education.map((item) => (
              <QualificationItem key={item.id} item={item} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">No qualifications on your profile yet.</p>
        )}
        {full && (
          <Link to="/account/experience" className="text-sm underline">
            Add a qualification
          </Link>
        )}
      </div>
    </CheckCard>
  );
}

const KIND = {
  identity: "Identity",
  right_to_work: "Right to work",
  qualification: "Qualification",
};

function History({ checks }: { checks: Checks["checks"] }) {
  if (checks.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {checks.map((check) => (
            <li key={check.id} className="flex justify-between gap-3">
              <span>
                {KIND[check.kind]}
                {check.title && `: ${check.title}`}
                <span className="block text-muted-foreground text-xs">
                  {formatDate(check.createdAt)}
                </span>
              </span>
              <span className="text-right">
                {check.kind === "right_to_work" && check.status === "requires_input"
                  ? "Waiting for your email"
                  : STATUS[check.status]}
                {check.reference && (
                  <span className="block font-mono text-muted-foreground text-xs">
                    {check.reference}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
