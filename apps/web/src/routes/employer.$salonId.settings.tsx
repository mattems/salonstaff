import { Card, CardContent, CardDescription, CardHeader } from "@salonstaff/ui/components/card";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AbnBadge, readSalonForm, SalonFields, SalonStatusBanner } from "@/components/employer";
import { CheckboxField, FormMessage, SubmitButton, useAction } from "@/components/form";
import { PageHeader } from "@/components/page";
import { PageTabs, tabOf } from "@/components/page-tabs";
import { SalonPictures } from "@/components/salon-pictures";
import { api, unwrap } from "@/lib/api";
import { layoutData } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";
import { forgetMe } from "@/lib/session";

/** A salon's details (D-77: in tabs): its details, its photos, and whether it has a page. */
const TABS = ["details", "photos", "page"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/employer/$salonId/settings")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab | undefined } => ({
    tab: tabOf(TABS, search.tab),
  }),
  loader: async ({ params, parentMatchPromise }) => {
    const salon = await layoutData(parentMatchPromise);
    if (salon.role !== "owner") {
      throw redirect({ to: "/employer/$salonId", params: { salonId: params.salonId } });
    }
    return salon;
  },
  head: () => privatePage("Salon details"),
  component: Settings,
});

function Settings() {
  const salon = Route.useLoaderData();
  const salonId = salon.id;
  const action = useAction();
  const listing = useAction();
  const router = useRouter();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const details = (
    <Card>
      <CardContent className="space-y-4">
        <AbnBadge salon={salon} />
        <form
          className="space-y-4"
          onSubmit={action.submit(async (form) => {
            const salonForm = readSalonForm(form);
            // A blank optional field clears it (left out would keep the old value).
            const body = {
              ...salonForm,
              website: salonForm.website ?? null,
              instagram: salonForm.instagram ?? null,
              tiktok: salonForm.tiktok ?? null,
              about: salonForm.about ?? null,
            };
            unwrap(
              await api.PATCH("/v1/employer/salons/{salonId}", {
                params: { path: { salonId } },
                body,
              }),
            );
            forgetMe();
            toast.success("Saved");
            await router.invalidate();
          })}
        >
          <SalonFields salon={salon} errors={action.errors} />
          <FormMessage message={action.message} />
          <SubmitButton pending={action.pending}>Save</SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
  const photos = (
    <Card>
      <CardHeader>
        <CardDescription>For your salon's page. Your logo shows on your ads too.</CardDescription>
      </CardHeader>
      <CardContent>
        <SalonPictures
          key={salon.id}
          salon={salon}
          onChange={() => {
            forgetMe();
            void router.invalidate();
          }}
        />
      </CardContent>
    </Card>
  );
  const page = (
    <Card>
      <CardHeader>
        <CardDescription>
          A page on Salon Staff with your photos, details and jobs. Without it, your ads still show
          the salon's name.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={listing.submit(async (form) => {
            unwrap(
              await api.PATCH("/v1/employer/salons/{salonId}", {
                params: { path: { salonId } },
                body: { listed: form.get("listed") === "on" },
              }),
            );
            forgetMe();
            toast.success("Saved");
            await router.invalidate();
          })}
        >
          <CheckboxField
            key={String(salon.listed)}
            label="Show my salon's page"
            name="listed"
            defaultChecked={salon.listed}
          />
          <FormMessage message={listing.message} />
          <SubmitButton pending={listing.pending}>Save</SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Salon details" />
      {/* Suspended or removed; "We're checking your salon" is on its page and Post a job. */}
      {salon.status !== "active" && <SalonStatusBanner salon={salon} />}
      <PageTabs
        value={tab}
        onChange={(next) => void navigate({ search: { tab: next }, replace: true })}
        tabs={[
          { value: "details", label: "Details", content: details },
          { value: "photos", label: "Photos", content: photos },
          { value: "page", label: "Salon page", content: page },
        ]}
      />
    </div>
  );
}
