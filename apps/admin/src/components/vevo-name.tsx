import { type VevoDetails, vevoNameOf, vevoVerdicts } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";

/** What these need of a check: whose it is, and what came with it. */
export type VevoCheck = { provider: string; details: unknown; person: { name: string } };

const isVevoDetails = (value: unknown): value is VevoDetails =>
  typeof value === "object" && value !== null && Array.isArray((value as VevoDetails).conditions);

/**
 * What a My VEVO check's email shows (D-08): whose visa, how recent, whether it's in effect and
 * lets them work, each passed, failed or for staff to look at. From its PDF when that was read,
 * else only the subject's name. Null for any other check.
 */
export function vevoOf(check: VevoCheck) {
  if (check.provider !== "my_vevo") return null;
  const { emailSubject, receivedAt, vevo } = (check.details ?? {}) as Record<string, unknown>;
  return vevoVerdicts({
    details: isVevoDetails(vevo) ? vevo : null,
    subjectName: typeof emailSubject === "string" ? vevoNameOf(emailSubject) : null,
    profileName: check.person.name,
    receivedAt: typeof receivedAt === "string" ? receivedAt : null,
    today: new Date().toISOString().slice(0, 10),
  });
}

/** Says in the queue when a VEVO email's name isn't the person's. */
export function NameDiffers(props: { check: VevoCheck }) {
  const name = vevoOf(props.check)?.name;
  if (name?.verdict !== "failed") return null;
  return (
    <Badge variant="destructive" className="ml-2" title={`The VEVO email is for ${name.name}`}>
      Name differs
    </Badge>
  );
}
