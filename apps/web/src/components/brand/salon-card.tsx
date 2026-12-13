/**
 * A salon in a list on the public pages (D-64): a strip of its cover, the logo over its edge, the
 * name and tick, the suburb, two lines of its About, and whether it's hiring.
 */
import { cn } from "@salonstaff/ui/lib/utils";
import { BriefcaseBusiness } from "lucide-react";
import type { Schemas } from "@/lib/api";
import { AppLink } from "../app-link";
import { distanceText } from "../near-me";
import { BrandLogo, VerifiedTick } from "./parts";

export type ListedSalon = Schemas["DirectorySalon"];

/** A salon without a cover gets one of the soft tiles, taking turns down the list. */
const STRIPS = ["bg-sage-tile", "bg-rose-tile", "bg-teal-soft", "bg-bone-muted"] as const;

export function SalonCard({ salon, index = 0 }: { salon: ListedSalon; index?: number }) {
  const away = distanceText(salon.distanceKm);
  return (
    <AppLink
      preload
      href={salon.path}
      className="group flex flex-col overflow-hidden rounded-2xl bg-white text-stone-900 shadow-[0_2px_12px_rgba(28,25,23,0.06)] transition-shadow hover:shadow-[0_4px_20px_rgba(28,25,23,0.1)]"
    >
      <div className={cn("relative h-[110px] sm:h-[120px]", STRIPS[index % STRIPS.length])}>
        {salon.heroUrl && (
          <img
            src={salon.heroUrl}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col px-[18px] pb-[18px]">
        <BrandLogo
          name={salon.name}
          logoUrl={salon.logoUrl}
          size="md"
          className="relative -mt-[26px] size-[52px] rounded-[14px] border-[3px] border-white"
        />
        <h2 className="mt-2.5 flex items-center gap-1.5 font-semibold text-lg leading-6 tracking-[-0.2px]">
          <span className="truncate group-hover:underline">{salon.name}</span>
          {salon.verified && <VerifiedTick className="size-[15px]" />}
        </h2>
        <p className="text-sm text-stone-600 leading-5">
          {salon.suburb}, {salon.state}
          {away && ` · ${away}`}
        </p>
        {salon.about && (
          <p className="mt-2 line-clamp-2 text-sm text-stone-600 leading-[21px]">{salon.about}</p>
        )}
        <div className="mt-auto flex min-h-7 items-center pt-3.5">
          {salon.liveJobs > 0 ? (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-teal-soft px-3 font-semibold text-[13px] text-teal">
              <BriefcaseBusiness className="size-3.5" aria-hidden />
              {salon.liveJobs === 1 ? "1 job open" : `${salon.liveJobs} jobs open`}
            </span>
          ) : (
            <span className="text-[13px] text-stone-600">Not hiring right now</span>
          )}
        </div>
      </div>
    </AppLink>
  );
}

/** Salons in a grid: three across on a wide screen, one on a phone. */
export function SalonGrid({ salons }: { salons: ListedSalon[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
      {salons.map((salon, index) => (
        <SalonCard key={salon.id} salon={salon} index={index} />
      ))}
    </div>
  );
}
