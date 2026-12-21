/**
 * Site-wide switches (D-29) and prices (D-65). Owners only; each change is in the audit log as
 * `settings.changed`.
 */

import { confirmationTargets, type IdCheckMethod, PRICING } from "@salonstaff/shared";
import { Alert, AlertDescription, AlertTitle } from "@salonstaff/ui/components/alert";
import { Button } from "@salonstaff/ui/components/button";
import { Input } from "@salonstaff/ui/components/input";
import { Label } from "@salonstaff/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@salonstaff/ui/components/radio-group";
import { Switch } from "@salonstaff/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/page";
import { api, unwrap } from "@/lib/api";
import { confirmErrorMessage, confirmWithPasskey } from "@/lib/confirm";
import { formatMoney } from "@/lib/format";
import { can, meQuery, queryClient, settingsQuery } from "@/lib/queries";

interface Change {
  id_check?: boolean;
  id_check_method?: IdCheckMethod;
  free_listings?: boolean;
  listing_price_cents?: number;
  featured_price_cents?: number;
}

export function SettingsPage() {
  const me = useQuery(meQuery);
  const allowed = me.data ? can(me.data, "settings:manage") : false;
  const settings = useQuery({ ...settingsQuery, enabled: allowed });
  const change = useMutation({
    mutationFn: async (body: Change) => {
      // Settings for the whole site, free listings and prices among them: confirmed with a passkey.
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
      } else if (body.id_check_method !== undefined) {
        toast.success(
          after.id_check_method === "manual"
            ? "ID checks are photos you check"
            : "ID checks are by Vericheck",
        );
      } else if (body.free_listings !== undefined) {
        toast.success(after.free_listings ? "Job listings are free" : "Job listings are paid");
      } else {
        toast.success("Prices saved");
      }
    },
    onError: (error) => toast.error(confirmErrorMessage(error)),
  });
  if (!me.data) return null;

  const header = (
    <PageHeader title="Settings" description="Switches and prices for the whole site." />
  );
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
  const idCheckMethod = settings.data?.id_check_method ?? "manual";
  const freeListings = settings.data?.free_listings ?? true;
  return (
    <>
      {header}
      <Section title="Pricing">
        <div className="flex items-start justify-between gap-6 p-4">
          <div className="grid gap-1">
            <Label htmlFor="free-listings">Free job listings</Label>
            <p className="text-sm text-muted-foreground">
              On: every salon publishes jobs free (D-32). Off: a job needs a listing credit, or a
              free period given to the salon. Featuring a job is paid either way. Before turning it
              off, tell salons and switch payments on (BILLING and Stripe's keys).
            </p>
          </div>
          <Switch
            id="free-listings"
            checked={freeListings}
            disabled={!settings.data || change.isPending}
            onCheckedChange={(on) => change.mutate({ free_listings: on })}
          />
        </div>
        <Prices
          listingCents={settings.data?.listing_price_cents}
          featuredCents={settings.data?.featured_price_cents}
          pending={change.isPending}
          onSave={(prices) => change.mutate(prices)}
        />
      </Section>
      <Section title="Verification">
        <div className="flex items-start justify-between gap-6 p-4">
          <div className="grid gap-1">
            <Label htmlFor="id-check">ID checks</Label>
            <p className="text-sm text-muted-foreground">
              The optional ID check that earns job seekers the "ID verified" badge. Off: the website
              and app don't offer it, it leaves profile strength, and the privacy policy leaves it
              out. Before turning it on, update the App Store privacy label and Google Play's data
              safety form, and release the app that asks for photos (D-80).
            </p>
          </div>
          <Switch
            id="id-check"
            checked={idCheck}
            disabled={!settings.data || change.isPending}
            onCheckedChange={(on) => change.mutate({ id_check: on })}
          />
        </div>
        <div className="grid gap-3 border-t p-4">
          <div className="grid gap-1">
            <Label>How</Label>
            <p className="text-sm text-muted-foreground">
              Photos: a photo of their ID and a selfie holding it, which you check in Checks; both
              are deleted when you decide (D-80). Vericheck: its capture screens decide, once its
              live key is set (D-25).
            </p>
          </div>
          <RadioGroup
            value={idCheckMethod}
            disabled={!settings.data || change.isPending}
            onValueChange={(value) =>
              value !== idCheckMethod && change.mutate({ id_check_method: value as IdCheckMethod })
            }
          >
            <Label className="flex items-center gap-2 font-normal">
              <RadioGroupItem value="manual" />
              Photos, checked by staff
            </Label>
            <Label className="flex items-center gap-2 font-normal">
              <RadioGroupItem value="vericheck" />
              Vericheck
            </Label>
          </RadioGroup>
        </div>
      </Section>
    </>
  );
}

/** Dollars as typed ("49", "49.50") in cents, or null when it isn't a price staff may set. */
function centsOf(dollars: string): number | null {
  const value = Number(dollars);
  if (!dollars.trim() || !Number.isFinite(value)) return null;
  const cents = Math.round(value * 100);
  return cents >= PRICING.minCents && cents <= PRICING.maxCents ? cents : null;
}

const dollarsOf = (cents: number | undefined) => (cents === undefined ? "" : String(cents / 100));

/** The listing and featured prices (D-65), in dollars, saved together. */
function Prices(props: {
  listingCents: number | undefined;
  featuredCents: number | undefined;
  pending: boolean;
  onSave: (prices: { listing_price_cents: number; featured_price_cents: number }) => void;
}) {
  const [listing, setListing] = useState("");
  const [featured, setFeatured] = useState("");
  // Filled in once the settings load, and again after a save.
  useEffect(() => setListing(dollarsOf(props.listingCents)), [props.listingCents]);
  useEffect(() => setFeatured(dollarsOf(props.featuredCents)), [props.featuredCents]);
  const listingCents = centsOf(listing);
  const featuredCents = centsOf(featured);
  const valid = listingCents !== null && featuredCents !== null;
  const changed = listingCents !== props.listingCents || featuredCents !== props.featuredCents;
  const loaded = props.listingCents !== undefined;
  return (
    <form
      className="grid gap-4 border-t p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) {
          props.onSave({ listing_price_cents: listingCents, featured_price_cents: featuredCents });
        }
      }}
    >
      <div className="grid gap-1">
        <Label>Prices</Label>
        <p className="text-sm text-muted-foreground">
          In dollars, GST included, from {formatMoney(PRICING.minCents)} to{" "}
          {formatMoney(PRICING.maxCents)}. A listing runs for {PRICING.listingDurationDays} days. A
          new price shows on the website straight away and applies to checkouts started after it;
          payments already made keep theirs.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <PriceField id="listing-price" label="Job listing" value={listing} onChange={setListing} />
        <PriceField
          id="featured-price"
          label="Featured job"
          value={featured}
          onChange={setFeatured}
        />
        <Button type="submit" disabled={!loaded || props.pending || !valid || !changed}>
          Save prices
        </Button>
      </div>
      {loaded && !valid && (
        <p className="text-sm text-destructive">
          {`Each price must be from ${formatMoney(PRICING.minCents)} to ${formatMoney(PRICING.maxCents)}.`}
        </p>
      )}
    </form>
  );
}

function PriceField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input
        id={props.id}
        type="number"
        inputMode="decimal"
        min={PRICING.minCents / 100}
        max={PRICING.maxCents / 100}
        step="0.01"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        className="w-32"
      />
    </div>
  );
}
