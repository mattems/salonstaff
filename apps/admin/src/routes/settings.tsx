/**
 * Site-wide switches (D-29). Owners only; each change is in the audit log as `settings.changed`.
 */
import { Alert, AlertDescription, AlertTitle } from "@salonstaff/ui/components/alert";
import { Label } from "@salonstaff/ui/components/label";
import { Switch } from "@salonstaff/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/page";
import { api, errorMessage, unwrap } from "@/lib/api";
import { can, meQuery, queryClient, settingsQuery } from "@/lib/queries";

export function SettingsPage() {
  const me = useQuery(meQuery);
  const allowed = me.data ? can(me.data, "settings:manage") : false;
  const settings = useQuery({ ...settingsQuery, enabled: allowed });
  const change = useMutation({
    mutationFn: async (idCheck: boolean) =>
      unwrap(await api.PATCH("/admin/v1/settings", { body: { id_check: idCheck } })),
    onSuccess: async (after) => {
      queryClient.setQueryData(settingsQuery.queryKey, after);
      toast.success(after.id_check ? "ID checks are on" : "ID checks are off");
    },
    onError: (error) => toast.error(errorMessage(error)),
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
  return (
    <>
      {header}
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
            onCheckedChange={(on) => change.mutate(on)}
          />
        </div>
      </Section>
    </>
  );
}
