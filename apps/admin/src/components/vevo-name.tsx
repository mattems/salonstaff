import { vevoNameMatches, vevoNameOf } from "@salonstaff/shared";
import { Alert, AlertDescription } from "@salonstaff/ui/components/alert";
import { Badge } from "@salonstaff/ui/components/badge";

/** What these need of a check: whose it is, and what came with it. */
type VevoCheck = { provider: string; details: unknown; person: { name: string } };

/**
 * The name in a My VEVO email (its subject says whose visa it is), and whether it's the person's:
 * a genuine VEVO email can still be someone else's (D-08). Null for any other check, or once
 * decided (the subject is gone then). `name` is null when the subject isn't VEVO's usual one.
 */
function vevoName(check: VevoCheck): { name: string | null; matches: boolean } | null {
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

/** The VEVO email's name next to the person's, so staff see at once whose visa it is. */
export function VevoName(props: { check: VevoCheck }) {
  const vevo = vevoName(props.check);
  if (!vevo) return null;
  const theirs = props.check.person.name || "no name";
  if (!vevo.name) {
    return (
      <p className="text-sm text-muted-foreground">
        The subject doesn't say whose visa it is: check the name in the email matches their profile
        ({theirs}).
      </p>
    );
  }
  if (vevo.matches) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Name in the email</span>
        <span className="font-medium">{vevo.name}</span>
        <Badge variant="secondary">Matches their profile</Badge>
      </p>
    );
  }
  return (
    <Alert variant="destructive">
      <AlertDescription>
        This VEVO email is for {vevo.name}, but their profile says {theirs}. It may be someone
        else's visa: check it's them before approving, or reject it.
      </AlertDescription>
    </Alert>
  );
}
