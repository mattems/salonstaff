import { BRAND, ENDORSEMENT_RELATIONSHIPS, endorsementSchema } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  BrandCheckbox,
  BrandError,
  BrandField,
  BrandSelectField,
  BrandTextArea,
} from "@/components/brand/field";
import { FormPage, Sheet } from "@/components/brand/form-page";
import { pill } from "@/components/brand/pill";
import { formText, parse, useAction } from "@/components/form";
import { api, orNull, unwrap } from "@/lib/api";
import { initials } from "@/lib/format";
import { privatePage } from "@/lib/seo";

/**
 * A referee writes an endorsement from the link in their email (D-13). No account needed. In the
 * brand (D-71).
 */
export const Route = createFileRoute("/endorse/$token")({
  loader: async ({ params }) => ({
    ask: orNull(
      await api.GET("/v1/endorsements/{token}", { params: { path: { token: params.token } } }),
    ),
  }),
  head: () => privatePage("Write an endorsement"),
  component: Endorse,
});

function Endorse() {
  const { ask } = Route.useLoaderData();
  const { token } = Route.useParams();
  const { me } = Route.useRouteContext();
  const action = useAction();
  const [done, setDone] = useState(false);
  const [contactOk, setContactOk] = useState(false);
  const e = action.errors;

  if (done || !ask) {
    return (
      <FormPage
        title={done ? "Thank you" : "This link has expired or was already used"}
        lead={
          done
            ? `${ask?.name ?? "They"} will see what you wrote and choose whether to show it on their ${BRAND.name} profile.`
            : "Ask the person to send you a new one."
        }
      >
        {!me && <ForSalons />}
      </FormPage>
    );
  }

  return (
    <FormPage
      title={`Endorse ${ask.name}`}
      lead="A few honest words about working with them. Salons looking to hire will read it."
      width="wide"
    >
      <div className="flex items-center gap-4 rounded-2xl border border-hairline bg-white p-4 sm:p-5">
        {ask.photoUrl ? (
          <img
            src={ask.photoUrl}
            alt={ask.name}
            className="size-14 shrink-0 rounded-full bg-bone-muted object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-bone-muted font-semibold text-stone-600"
          >
            {initials(ask.name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-semibold leading-6">{ask.name}</p>
          {ask.headline && <p className="text-[15px] text-stone-600">{ask.headline}</p>}
          {ask.note && <p className="mt-1 text-[15px] leading-normal">“{ask.note}”</p>}
        </div>
      </div>
      <Sheet>
        <form
          className="grid gap-5"
          onSubmit={action.submit(async (form) => {
            const body = parse(endorsementSchema, {
              ...formText(form),
              contactOk: form.get("contactOk") === "on",
              showSalon: form.get("showSalon") === "on",
            });
            unwrap(
              await api.POST("/v1/endorsements/{token}", { params: { path: { token } }, body }),
            );
            setDone(true);
          })}
        >
          <div className="grid items-start gap-5 sm:grid-cols-2 sm:gap-4">
            <BrandField
              label="Your name"
              name="name"
              defaultValue={ask.refereeName}
              required
              error={e.name}
            />
            <BrandField
              label="Your role"
              name="title"
              placeholder="Salon owner"
              required
              error={e.title}
            />
          </div>
          <div className="grid items-start gap-5 sm:grid-cols-2 sm:gap-4">
            <BrandField
              label="Where you worked together"
              name="salonName"
              placeholder="Salon name"
              required
              error={e.salonName}
            />
            <BrandSelectField
              label="You…"
              name="relationship"
              options={ENDORSEMENT_RELATIONSHIPS}
              placeholder="Choose"
              error={e.relationship}
            />
          </div>
          <BrandTextArea
            label={`What's ${ask.name.split(" ")[0]} like to work with?`}
            name="body"
            rows={6}
            maxLength={1000}
            required
            hint="Their skills, how they are with clients and the team. They can show or hide it, but not change it."
            error={e.body}
          />
          <BrandCheckbox
            label="Salons they apply to may contact me about them"
            name="contactOk"
            checked={contactOk}
            onChange={(event) => setContactOk(event.currentTarget.checked)}
          />
          <BrandField
            label={contactOk ? "Your phone" : "Your phone (optional)"}
            name="phone"
            type="tel"
            autoComplete="tel"
            required={contactOk}
            hint="Needed if you tick the box above. Only salons they apply to see it, with your email."
            error={e.phone}
          />
          <BrandCheckbox
            label="If I'm on a salon's team on Salon Staff, link that salon to this"
            name="showSalon"
          />
          <BrandError message={action.message} />
          <button
            type="submit"
            disabled={action.pending}
            className={cn(pill("light", "solid", "lg"), "w-full")}
          >
            {action.pending ? "Sending…" : "Send endorsement"}
          </button>
          <p className="text-[13px] text-stone-500 leading-normal">
            Your name, role, salon and what you wrote appear on their profile. Your email and phone
            never do.
          </p>
        </form>
      </Sheet>
      {!me && <ForSalons className="mt-6" />}
    </FormPage>
  );
}

/** Referees are often salon owners: point those who aren't signed in at listing their salon. */
function ForSalons({ className }: { className?: string }) {
  return (
    <section className={cn("rounded-3xl bg-teal-soft p-5 sm:p-6", className)}>
      <h2 className="font-bold text-lg leading-6">Run a salon?</h2>
      <p className="mt-1.5 text-[15px] text-stone-700 leading-normal">
        Add your salon to {BRAND.name} and post jobs. Hair and beauty people across Australia apply
        with one profile, endorsements included.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          to="/sign-in"
          search={{ as: "employer", next: "/employer" }}
          className={pill("light", "solid", "md")}
        >
          Add your salon and post a job
        </Link>
        <Link to="/for-salons" className={pill("light", "outline", "md")}>
          How it works
        </Link>
      </div>
    </section>
  );
}
