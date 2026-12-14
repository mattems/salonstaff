/**
 * A listing's claim page (`{salon page}/claim`, D-04, D-22), in the brand (D-71): the claim
 * itself is `ClaimFlow`, as in the add-a-salon wizard.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import type { Me } from "@/lib/session";
import { AppLink } from "./app-link";
import { BrandNotice } from "./brand/field";
import { FormPage, Sheet, WrongKindSheet } from "./brand/form-page";
import { BrandLogo } from "./brand/parts";
import { pill } from "./brand/pill";
import { ClaimFlow } from "./claim-flow";
import type { SalonPage } from "./salons-pages";

export function ClaimView({ page, me }: { page: SalonPage; me: Me | null }) {
  const { salon } = page;
  const navigate = useNavigate();
  const claimPath = `${salon.path}/claim`;
  const mine = me?.salons.find((s) => s.id === salon.id);
  return (
    <FormPage
      overline="Claim a listing"
      title={`Claim ${salon.name}`}
      lead="Manage this listing and post jobs. First we check you run the business."
      crumbs={[...page.breadcrumbs, { name: "Claim", path: claimPath }]}
    >
      <div className="flex items-center gap-3.5 rounded-2xl border border-hairline bg-white p-4">
        <BrandLogo name={salon.name} logoUrl={salon.logoUrl} size="md" />
        <div className="min-w-0">
          <p className="font-semibold leading-6">{salon.name}</p>
          <p className="text-[15px] text-stone-600">
            {salon.suburb} {salon.state} {salon.postcode}
          </p>
        </div>
      </div>
      {mine?.role === "owner" ? (
        <BrandNotice title="You already own this salon">
          <AppLink
            href={`/employer/${salon.id}`}
            className="font-semibold text-teal hover:text-[#173c43]"
          >
            Open it in your salon area
          </AppLink>
        </BrandNotice>
      ) : !me ? (
        <Sheet>
          <p className="text-[15px] text-stone-600">
            Sign in or create an account to claim this listing.
          </p>
          <AppLink
            href={`/sign-in?as=employer&next=${encodeURIComponent(claimPath)}`}
            className={cn(pill("light", "solid", "lg"), "w-full")}
          >
            Sign in to claim
          </AppLink>
        </Sheet>
      ) : me.kind !== "salon" ? (
        <WrongKindSheet me={me} what="Claiming a listing" here={claimPath} />
      ) : (
        <Sheet>
          <ClaimFlow
            salonId={salon.id}
            salonName={salon.name}
            me={me}
            onClaimed={(claimed) =>
              void navigate({
                to: "/employer/onboarding",
                search: { claimed: claimed.id },
              })
            }
          />
        </Sheet>
      )}
    </FormPage>
  );
}
