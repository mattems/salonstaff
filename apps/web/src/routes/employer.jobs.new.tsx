import { Button } from "@salonstaff/ui/components/button";
import { Card, CardContent } from "@salonstaff/ui/components/card";
import { Label } from "@salonstaff/ui/components/label";
import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { toast } from "sonner";
import {
  EntitlementSummary,
  JobFields,
  NotifyFields,
  payPath,
  readJobForm,
  readNotify,
  SalonStatusBanner,
} from "@/components/employer";
import { FormMessage, SubmitButton, selectClass, useAction } from "@/components/form";
import { PageHeader } from "@/components/page";
import { api, unwrap } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { dollars } from "@/lib/format";
import { layoutData, useSalons } from "@/lib/salon-area";
import { privatePage } from "@/lib/seo";

/**
 * Post a job (D-20): you choose which of your salons it's for, then the job. `?salon=` picks the
 * salon; with only one, it's that one.
 */
export const Route = createFileRoute("/employer/jobs/new")({
  validateSearch: (search: Record<string, unknown>): { salon?: string | undefined } => ({
    salon: typeof search.salon === "string" ? search.salon : undefined,
  }),
  loaderDeps: ({ search }) => ({ salon: search.salon }),
  loader: async ({ deps, parentMatchPromise }) => {
    const path = { salonId: deps.salon ?? "" };
    const [{ salons }, salon, team] = await Promise.all([
      layoutData(parentMatchPromise),
      deps.salon ? api.GET("/v1/employer/salons/{salonId}", { params: { path } }) : null,
      deps.salon ? api.GET("/v1/employer/salons/{salonId}/team", { params: { path } }) : null,
    ]);
    if (salons.length === 0) throw redirect({ to: "/employer/onboarding" });
    const open = salons.filter((s) => s.status === "active");
    // Only one it could be for: that one.
    if (!deps.salon && open.length === 1) {
      throw redirect({ to: "/employer/jobs/new", search: { salon: open[0]?.id } });
    }
    if (!salon || !team || salon.response.status === 404) return null;
    return { salon: unwrap(salon), team: unwrap(team).members };
  },
  head: () => privatePage("Post a job"),
  component: NewJob,
});

function NewJob() {
  const chosen = Route.useLoaderData();
  const salons = useSalons();
  const navigate = Route.useNavigate();
  return (
    <div className="w-full max-w-3xl space-y-6">
      <PageHeader
        title="Post a job"
        description={
          chosen ? <EntitlementSummary salon={chosen.salon} /> : "First, choose the salon."
        }
      />
      {salons.length > 1 && (
        <div className="grid gap-2">
          <Label htmlFor="salon">Which salon is it for?</Label>
          <select
            id="salon"
            className={cn(selectClass)}
            value={chosen?.salon.id ?? ""}
            onChange={(e) =>
              void navigate({ search: { salon: e.target.value || undefined }, replace: true })
            }
          >
            <option value="" disabled>
              Choose a salon
            </option>
            {salons.map((salon) => (
              <option key={salon.id} value={salon.id} disabled={salon.status !== "active"}>
                {salon.name}
                {salon.status !== "active" ? ` (${salon.status})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {/* A new salon starts a new form, at that salon's address. */}
      {chosen && <JobForm key={chosen.salon.id} salon={chosen.salon} team={chosen.team} />}
    </div>
  );
}

function JobForm({
  salon,
  team,
}: {
  salon: NonNullable<ReturnType<typeof Route.useLoaderData>>["salon"];
  team: NonNullable<ReturnType<typeof Route.useLoaderData>>["team"];
}) {
  const salonId = salon.id;
  const navigate = useNavigate();
  const action = useAction();
  const { listingPriceCents } = useFeatures();
  /** Which button sent the form. */
  const publish = useRef(true);
  // Publishing straight away, paying first (D-76), or asking an owner to pay.
  const route = payPath(salon);
  return (
    <>
      <SalonStatusBanner salon={salon} />
      <Card>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={action.submit(async (form) => {
              // Paying or asking: saved as a draft first, then paid for or asked about.
              const then = publish.current && route !== "publish" ? route : null;
              const body = {
                ...readJobForm(form),
                notifyUserIds: readNotify(form),
                publish: publish.current && route === "publish",
              };
              const job = unwrap(
                await api.POST("/v1/employer/salons/{salonId}/jobs", {
                  params: { path: { salonId } },
                  body,
                }),
              );
              const path = { params: { path: { salonId, id: job.id } } };
              if (then === "pay") {
                const { url } = unwrap(
                  await api.POST("/v1/employer/salons/{salonId}/jobs/{id}/checkout", {
                    ...path,
                    body: { kind: "single_listing" },
                  }),
                );
                window.location.href = url;
                return;
              }
              if (then === "ask") {
                unwrap(
                  await api.POST("/v1/employer/salons/{salonId}/jobs/{id}/payment-requests", {
                    ...path,
                    body: { kind: "single_listing" },
                  }),
                );
              }
              toast.success(
                job.status === "published"
                  ? "Your job is live"
                  : then === "ask"
                    ? "Saved: we've asked your business's owners to pay"
                    : "Draft saved",
              );
              await navigate({
                to: "/employer/$salonId/jobs/$id",
                params: { salonId, id: job.id },
              });
            })}
          >
            <JobFields salon={salon} errors={action.errors} more={<NotifyFields team={team} />} />
            <FormMessage message={action.message} />
            <div className="flex flex-wrap gap-2">
              <SubmitButton
                pending={action.pending}
                disabled={route === "blocked"}
                onClick={() => {
                  publish.current = true;
                }}
              >
                {route === "pay"
                  ? `Pay ${dollars(listingPriceCents)} and publish`
                  : route === "ask"
                    ? "Save and ask an owner to pay"
                    : "Publish now"}
              </SubmitButton>
              <Button
                type="submit"
                variant="outline"
                disabled={action.pending}
                onClick={() => {
                  publish.current = false;
                }}
              >
                Save as draft
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
