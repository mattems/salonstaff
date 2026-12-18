import { vevoNameMatches, vevoNameOf } from "@salonstaff/shared";
import { Badge } from "@salonstaff/ui/components/badge";

/** What these need of a check: whose it is, and what came with it. */
export type VevoCheck = { provider: string; details: unknown; person: { name: string } };

/**
 * The name in a My VEVO email (its subject says whose visa it is), and whether it's the person's:
 * a genuine VEVO email can still be someone else's (D-08). Null for any other check, or once
 * decided (the subject is gone then). `name` is null when the subject isn't VEVO's usual one.
 */
export function vevoName(check: VevoCheck): { name: string | null; matches: boolean } | null {
  if (check.provider !== "my_vevo") return null;
  const subject = (check.details as { emailSubject?: unknown } | null)?.emailSubject;
  if (typeof subject !== "string") return null;
  const name = vevoNameOf(subject);
  return { name, matches: name ? vevoNameMatches(name, check.person.name) : false };
}

/** Says in the queue when a VEVO email's name isn't the person's. */
export function NameDiffers(props: { check: VevoCheck }) {
  const vevo = vevoName(props.check);
  if (!vevo?.name || vevo.matches) return null;
  return (
    <Badge variant="destructive" className="ml-2" title={`The VEVO email is for ${vevo.name}`}>
      Name differs
    </Badge>
  );
}
