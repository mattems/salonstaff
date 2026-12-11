/**
 * Site-wide switches (D-29). Owners only; each change is in the audit log as `settings.changed`.
 */

import { confirmationTargets } from "@salonstaff/shared";
import { Alert, AlertDescription, AlertTitle } from "@salonstaff/ui/components/alert";
import { Label } from "@salonstaff/ui/components/label";
import { Switch } from "@salonstaff/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/page";
import { api, unwrap } from "@/lib/api";
import { confirmErrorMessage, confirmWithPasskey } from "@/lib/confirm";
import { can, meQuery, queryClient, settingsQuery } from "@/lib/queries";

export function SettingsPage() {
  const me = useQuery(meQuery);
  const allowed = me.data ? can(me.data, "settings:manage") : false;
  const settings = useQuery({ ...settingsQuery, enabled: allowed });
  const change = useMutation({
    mutationFn: async (body: { id_check?: boolean; free_listings?: boolean }) => {
      // Switches for the whole site, free listings among them: confirmed with a passkey.
      const confirmation = await confirmWithPasskey(
        "settings.change",
        confirmationTargets.settings(body),
      );
      return unwrap(await api.PATCH("/admin/v1/settings", { body: { ...body, confirmation } }));
    },
    onSuccess: async (after, body) => {
      queryClient.setQueryData(settingsQuery.queryKey, after);
      if (body.id_check !== undefined) {
        toast.success(after.id_check ? "ID checks are on" : "ID checks are off");
      } else {
        toast.success(after.free_listings ? "Job listings are free" : "Job listings are paid");
      }
    },
    onError: (error) => toast.error(confirmErrorMessage(error)),
  });
  if (!me.data) return null;

  const header = <PageHeader title="Settings" description="Switches for the whole site." />;
  if (!allowed) {
    return (
      <>
        {header}
        <Alert>
          <AlertTitle>Only owners change settings</AlertTitle>
          <AlertDescription>Ask a staff owner if something here needs changing.</AlertDescription>
        </Alert>
      </>
    );
  }

  const idCheck = settings.data?.id_check ?? false;
  const freeListings = settings.data?.free_listings ?? true;
  return (
    <>
      {header}
      <Section title="Pricing">
        <div className="flex items-start justify-between gap-6 p-4">
          <div className="grid gap-1">
            <Label htmlFor="free-listings">Free job listings</Label>
            <p className="text-sm text-muted-foreground">
              On: every salon publishes jobs free (D-32). Off: a job needs a listing credit ($49),
              or a free period given to the salon. Featured ($29) is paid either way. Before turning
              it off, tell salons and switch payments on (BILLING and Stripe's keys).
            </p>
          </div>
          <Switch
            id="free-listings"
            checked={freeListings}
            disabled={!settings.data || change.isPending}
            onCheckedChange={(on) => change.mutate({ free_listings: on })}
          />
        </div>
      </Section>
      <Section title="Verification">
        <div className="flex items-start justify-between gap-6 p-4">
          <div className="grid gap-1">
            <Label htmlFor="id-check">ID checks (Vericheck)</Label>
            <p className="text-sm text-muted-foreground">
              The optional ID check that earns job seekers the "ID verified" badge. Off: the website
              and app don't offer it, it leaves profile strength, and the privacy policy leaves
              Vericheck out. Before turning it on, set Vericheck's live key, and update the App
              Store privacy label and Google Play's data safety form.
            </p>
          </div>
          <Switch
            id="id-check"
            checked={idCheck}
            disabled={!settings.data || change.isPending}
            onCheckedChange={(on) => change.mutate({ id_check: on })}
          />
        </div>
      </Section>
    </>
  );
}
