import { Button } from "@salonstaff/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import { Spinner } from "@salonstaff/ui/components/spinner";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Trash2Icon, UploadIcon } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";
import {
  EmailCard,
  loadAccountSecurity,
  Sessions,
  SignInMethods,
} from "@/components/account-security";
import { DeleteAccountButton } from "@/components/delete-account";
import { FormMessage, formText, SubmitButton, TextField, useAction } from "@/components/form";
import { PageHeader } from "@/components/page";
import { PageTabs, tabOf } from "@/components/page-tabs";
import { PersonAvatar } from "@/components/person-avatar";
import { api, errorMessage, multipart, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";
import { forgetMe } from "@/lib/session";

/**
 * A salon's account (D-61), in tabs (D-77): your details (photo, name, phone, and deleting the
 * account at the end), signing in (email, Google and Apple), and the devices you're signed in on.
 */
const TABS = ["details", "sign-in", "devices"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/employer/account")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab | undefined } => ({
    tab: tabOf(TABS, search.tab),
  }),
  beforeLoad: ({ context }) => {
    // A job seeker's account has their profile instead.
    if (context.me.kind !== "salon") throw redirect({ to: "/account" });
  },
  loader: () => loadAccountSecurity(),
  head: () => privatePage("Your account"),
  component: Account,
});

function Account() {
  const { methods, sessions } = Route.useLoaderData();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Your account" />
      <PageTabs
        value={tab}
        onChange={(next) => void navigate({ search: { tab: next }, replace: true })}
        tabs={[
          {
            value: "details",
            label: "Your details",
            content: (
              <div className="space-y-6">
                <DetailsCard />
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>Delete your account</CardTitle>
                    <CardDescription>
                      You leave every team. A salon where you're the only owner goes too: one you
                      added is deleted, one you claimed goes back to the directory. To keep it, make
                      someone else an owner first.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <DeleteAccountButton warning="Your account goes, and so does every salon where you're the only owner, with its jobs and applicants. This can't be undone." />
                  </CardContent>
                </Card>
              </div>
            ),
          },
          {
            value: "sign-in",
            label: "Signing in",
            content: (
              <div className="space-y-6">
                <EmailCard email={methods.email} mobileOnly={methods.mobileOnly} />
                <SignInMethods methods={methods} />
              </div>
            ),
          },
          {
            value: "devices",
            label: "Devices",
            content: <Sessions sessions={sessions} showIp={false} />,
          },
        ]}
      />
    </div>
  );
}

/** Your photo, name and phone: what your team and job seekers see of you. */
function DetailsCard() {
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const action = useAction();
  return (
    <Card>
      <CardHeader>
        <CardDescription>
          Your team and job seekers see your name and photo on your messages and invites.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <PhotoRow name={me.name} photoUrl={me.photoUrl} />
        <form
          className="space-y-4"
          onSubmit={action.submit(async (form) => {
            const { name = "", contactPhone = "" } = formText(form);
            unwrap(await api.PATCH("/v1/me", { body: { name, contactPhone } }));
            forgetMe();
            toast.success("Saved");
            await router.invalidate();
          })}
        >
          <TextField
            label="Name"
            name="name"
            defaultValue={me.name}
            maxLength={100}
            required
            error={action.errors.name}
          />
          <TextField
            label="Phone (optional)"
            name="contactPhone"
            type="tel"
            autoComplete="tel"
            defaultValue={me.contactPhone ?? ""}
            maxLength={20}
            hint="A business is told it when you claim its listing. It isn't a way to sign in."
            error={action.errors.contactPhone}
          />
          <FormMessage message={action.message} />
          <SubmitButton pending={action.pending}>Save</SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}

/** Your photo beside a button that picks and uploads one in a go, as a salon's logo does. */
function PhotoRow({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);

  async function save(file: File | null) {
    setBusy(file ? "save" : "remove");
    try {
      if (file) {
        const form = new FormData();
        form.append("file", file);
        unwrap(await api.POST("/v1/me/photo", multipart(form)));
      } else {
        unwrap(await api.DELETE("/v1/me/photo"));
      }
      forgetMe();
      toast.success(file ? "Photo saved" : "Photo removed");
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void save(file);
  };

  return (
    <div className="flex items-center gap-4">
      <PersonAvatar
        name={name}
        photoUrl={photoUrl}
        className="size-16 [&_[data-slot=avatar-fallback]]:bg-teal-soft [&_[data-slot=avatar-fallback]]:font-semibold [&_[data-slot=avatar-fallback]]:text-base [&_[data-slot=avatar-fallback]]:text-teal"
      />
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            aria-label="Photo"
            onChange={pick}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => input.current?.click()}
          >
            {busy === "save" ? <Spinner /> : <UploadIcon />}
            {photoUrl ? "Change photo" : "Add a photo"}
          </Button>
          {photoUrl && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void save(null)}
            >
              {busy === "remove" ? <Spinner /> : <Trash2Icon />}
              Remove
            </Button>
          )}
        </div>
        <p className="text-muted-foreground text-xs">JPG, PNG, WebP or HEIC, up to 8MB.</p>
      </div>
    </div>
  );
}
