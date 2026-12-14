import {
  EMPLOYMENT_TYPES,
  ENDORSEMENT_RELATIONSHIPS,
  labelFor,
  PAY_PERIODS,
  RIGHT_TO_WORK,
  WEEKDAYS,
} from "@salonstaff/shared";
import { CardTable } from "@salonstaff/ui/card-table";
import { Avatar, AvatarFallback, AvatarImage } from "@salonstaff/ui/components/avatar";
import { Badge } from "@salonstaff/ui/components/badge";
import { Button } from "@salonstaff/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@salonstaff/ui/components/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@salonstaff/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { DetailList, EmptyList, Section } from "@/components/page";
import { formatDate, formatRelative, humanize, initials } from "@/lib/format";
import { jobRolesQuery, type UserDetail } from "@/lib/queries";

const APP_URL = import.meta.env.VITE_APP_URL;

type Profile = NonNullable<UserDetail["profile"]>;

/** "2024-03" → "Mar 2024". */
const month = (value: string) => {
  const [year, m] = value.split("-").map(Number);
  if (!year || !m) return value;
  return new Date(year, m - 1, 1).toLocaleDateString("en-AU", { month: "short", year: "numeric" });
};

const list = (values: string[], labels?: readonly { value: string; label: string }[]) =>
  values.length ? values.map((v) => (labels ? labelFor(labels, v) : v)).join(", ") : null;

const VISIBILITY: Record<Profile["visibility"], string> = {
  public: "Everyone with the share link, and salons",
  salons: "Salons",
  hidden: "Only salons they apply to",
};

const CONTACT_BY: Record<Profile["contact_by"], string> = {
  both: "Messages and phone",
  email: "Messages",
  phone: "Phone",
};

function pay(profile: Profile) {
  if (profile.pay_min === null) return "Rather not say";
  return `From $${profile.pay_min.toLocaleString("en-AU")} ${labelFor(PAY_PERIODS, profile.pay_period)}`;
}

/** A titled block inside the profile sheet. */
function Block(props: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-b">
      <div className="px-4 pt-4">
        <h3 className="text-sm font-medium">{props.title}</h3>
        {props.description ? (
          <p className="text-xs text-muted-foreground">{props.description}</p>
        ) : null}
      </div>
      {props.children}
    </section>
  );
}

/**
 * "View full profile": the job seeker's whole profile, as the salons they apply to see it, with
 * its settings and every endorsement, in a side sheet.
 */
export function ProfileSheet({ detail }: { detail: UserDetail }) {
  // Job roles live in the database (D-72); until they load, the stored values show.
  const roles = useQuery(jobRolesQuery).data;
  const { profile } = detail;
  if (!profile) return null;
  const name = `${profile.first_name} ${profile.last_name}`;
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          View full profile
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:w-3/4 data-[side=right]:sm:max-w-3xl">
        <SheetHeader className="border-b">
          <div className="flex items-start gap-4 pr-8">
            <Avatar className="size-16">
              {profile.photo_url ? <AvatarImage src={profile.photo_url} alt="" /> : null}
              <AvatarFallback>{initials(name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <SheetTitle>{name}</SheetTitle>
              <SheetDescription>
                {profile.headline ? (
                  <span className="block text-foreground">{profile.headline}</span>
                ) : null}
                {profile.suburb}, {profile.state} {profile.postcode} · last changed{" "}
                {formatRelative(profile.updated_at)}
              </SheetDescription>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <Badge variant={profile.open_to_work ? "secondary" : "outline"}>
                  {profile.open_to_work ? "Open to work" : "Not looking"}
                </Badge>
                <Badge variant="outline">Verification {profile.verification_score}/100</Badge>
                {profile.share_path ? (
                  <a
                    href={`${APP_URL}${profile.share_path}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 text-xs underline underline-offset-4"
                  >
                    Open their share page
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {profile.about ? (
            <p className="whitespace-pre-line border-b p-4 text-sm">{profile.about}</p>
          ) : null}
          <section className="border-b">
            <DetailList
              items={[
                ["Roles", list(profile.roles, roles)],
                ["Experience", `${profile.years_experience} years`],
                ["Specialties", list(profile.specialties)],
                ["Brands", list(profile.brands)],
                ["Work rights", labelFor(RIGHT_TO_WORK, profile.right_to_work)],
                ["Work wanted", list(profile.employment_types, EMPLOYMENT_TYPES)],
                ["Days", list(profile.available_days, WEEKDAYS)],
                [
                  "Available from",
                  profile.available_from ? formatDate(profile.available_from) : "Now",
                ],
                ["Travels up to", profile.travel_km === null ? null : `${profile.travel_km} km`],
                ["Pay", pay(profile)],
                ["Instagram", profile.instagram ? `@${profile.instagram}` : null],
                ["TikTok", profile.tiktok ? `@${profile.tiktok}` : null],
                ["Visible to", VISIBILITY[profile.visibility]],
                ["Salons contact them by", CONTACT_BY[profile.contact_by]],
              ]}
            />
          </section>

          <Block title={`Experience (${profile.experience.length})`}>
            {profile.experience.length === 0 ? (
              <EmptyList>No experience added.</EmptyList>
            ) : (
              <ul className="divide-y">
                {profile.experience.map((e) => (
                  <li key={e.id} className="p-4 text-sm">
                    <p className="font-medium">
                      {e.title} · {e.salon_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {month(e.start_month)} – {e.end_month ? month(e.end_month) : "now"}
                      {e.location ? ` · ${e.location}` : ""}
                    </p>
                    {e.description ? (
                      <p className="mt-1 whitespace-pre-line">{e.description}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title={`Qualifications (${profile.education.length})`}>
            {profile.education.length === 0 ? (
              <EmptyList>No qualifications added.</EmptyList>
            ) : (
              <ul className="divide-y">
                {profile.education.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-start gap-2 p-4 text-sm">
                    <div className="mr-auto min-w-0">
                      <p className="font-medium">{e.qualification}</p>
                      <p className="text-xs text-muted-foreground">
                        {[e.institution, e.year].filter(Boolean).join(" · ") || "–"}
                      </p>
                    </div>
                    <Badge variant={e.check_status === "verified" ? "secondary" : "outline"}>
                      {e.check_status ? humanize(e.check_status) : "Not checked"}
                      {e.check_reference ? ` · ${e.check_reference}` : ""}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          {profile.portfolio.length > 0 ? (
            <Block title={`Portfolio (${profile.portfolio.length})`}>
              <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
                {profile.portfolio.map((item) => (
                  <li key={item.id} className="text-xs">
                    <a href={item.image_url} target="_blank" rel="noreferrer">
                      <img
                        src={item.image_url}
                        alt={item.caption ?? ""}
                        className="aspect-square w-full rounded-md border object-cover"
                      />
                    </a>
                    {item.caption ? (
                      <p className="mt-1 text-muted-foreground">{item.caption}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Block>
          ) : null}

          <Block
            title={`Endorsements (${detail.endorsements.length})`}
            description="Every one they asked for, shown or hidden. Salons see only shown ones."
          >
            {detail.endorsements.length === 0 ? (
              <EmptyList>No endorsements asked for.</EmptyList>
            ) : (
              <ul className="divide-y">
                {detail.endorsements.map((e) => (
                  <li key={e.id} className="p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-auto font-medium">
                        {e.referee_name}
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {e.referee_email}
                        </span>
                      </p>
                      <Badge variant="outline">{humanize(e.status)}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {[
                        e.referee_title,
                        e.salon_name,
                        e.relationship ? labelFor(ENDORSEMENT_RELATIONSHIPS, e.relationship) : null,
                        e.written_at
                          ? `written ${formatDate(e.written_at)}`
                          : `asked ${formatDate(e.created_at)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {e.body ? <p className="mt-1 whitespace-pre-line">{e.body}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Block>
        </div>
      </SheetContent>
    </Sheet>
  );
}

const PROVIDERS: Record<string, string> = { google: "Google", apple: "Apple" };

/** How they sign in and where from: what tells a real person from a made-up account. */
export function SignIns({ detail }: { detail: UserDetail }) {
  const { sign_in: signIn, user } = detail;
  const ways = [
    signIn.mobile_verified ? `Mobile code (${user.phone})` : null,
    signIn.email_verified ? "Email code" : null,
    ...signIn.providers.map(
      (p) => `${PROVIDERS[p.provider] ?? p.provider} (connected ${formatDate(p.connected_at)})`,
    ),
  ].filter(Boolean);
  return (
    <Section
      title="Sign-in"
      description="The IP each account was made from is in History (Signed up)."
    >
      <DetailList items={[["Can sign in with", ways.join(", ") || "Nothing verified"]]} />
      {signIn.recent_sessions.length === 0 ? (
        <EmptyList>No sessions kept.</EmptyList>
      ) : (
        <CardTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Started</TableHead>
                <TableHead>IP</TableHead>
                <TableHead>Device</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {signIn.recent_sessions.map((s) => (
                <TableRow key={s.created_at}>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(s.created_at)}
                    {s.active ? null : (
                      <span className="text-xs text-muted-foreground"> · ended</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{s.ip ?? "–"}</TableCell>
                  <TableCell
                    className="max-w-[28rem] truncate text-xs text-muted-foreground"
                    title={s.user_agent ?? undefined}
                  >
                    {s.user_agent ?? "–"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardTable>
      )}
    </Section>
  );
}
