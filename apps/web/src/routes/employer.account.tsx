import { Badge } from "@salonstaff/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@salonstaff/ui/components/card";
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AccountSecurity, loadAccountSecurity } from "@/components/account-security";
import { DeleteAccountButton } from "@/components/delete-account";
import { FormMessage, formText, SubmitButton, TextField, useAction } from "@/components/form";
import { PageHeader } from "@/components/page";
import { PhotoPicker } from "@/components/photo-picker";
import { api, unwrap } from "@/lib/api";
import { privatePage } from "@/lib/seo";
import { forgetMe } from "@/lib/session";

/**
 * A salon's account (D-61): their name and phone, email and other ways they sign in, where they're
 * signed in, their salons, deleting it.
 */
export const Route = createFileRoute("/employer/account")({
  beforeLoad: ({ context }) => {
    // A job seeker's account has their profile instead.
    if (context.me.kind !== "salon") throw redirect({ to: "/account" });
  },
  loader: () => loadAccountSecurity(),
  head: () => privatePage("Your account"),
  component: Account,
});

const ROLE = { owner: "Owner", manager: "Manager" } as const;

function Account() {
  const { me } = Route.useRouteContext();
  const security = Route.useLoaderData();
  const router = useRouter();
  const action = useAction();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Your account" />
      <Card>
        <CardHeader>
          <CardTitle>Your details</CardTitle>
          <CardDescription>
            Your team and job seekers see your name on your messages and invites. When you claim a
            listing, the business is told your name and phone.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
              hint="Not a way to sign in: salon accounts sign in with email, Google or Apple."
              error={action.errors.contactPhone}
            />
            <FormMessage message={action.message} />
            <SubmitButton pending={action.pending}>Save</SubmitButton>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Your photo</CardTitle>
          <CardDescription>
            Shown beside your messages. JPG, PNG, WebP or HEIC, up to 8MB.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PhotoPicker photoUrl={me.photoUrl} name={me.name} />
        </CardContent>
      </Card>
      <AccountSecurity {...security} />
      <Card>
        <CardHeader>
          <CardTitle>Your salons</CardTitle>
        </CardHeader>
        <CardContent>
          {me.salons.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              None yet.{" "}
              <Link to="/employer/onboarding" className="underline">
                Add a salon
              </Link>
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {me.salons.map((salon) => (
                <li key={salon.id} className="flex items-center gap-2">
                  <Link
                    to="/employer/$salonId"
                    params={{ salonId: salon.id }}
                    className="font-medium hover:underline"
                  >
                    {salon.name}
                  </Link>
                  <Badge variant="outline">{ROLE[salon.role]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Delete your account</CardTitle>
          <CardDescription>
            You leave every team. A salon where you're the only owner goes too: one you added is
            deleted, one you claimed goes back to the directory. To keep it, make someone else an
            owner first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAccountButton warning="Your account goes, and so does every salon where you're the only owner, with its jobs and applicants. This can't be undone." />
        </CardContent>
      </Card>
    </div>
  );
}
