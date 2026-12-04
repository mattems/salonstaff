import { Avatar, AvatarFallback, AvatarImage } from "@salonstaff/ui/components/avatar";
import { cn } from "@salonstaff/ui/lib/utils";
import { initials } from "@/lib/format";

/** A person's picture (D-31), or their initials when they haven't one. */
export function PersonAvatar({
  name,
  photoUrl,
  className,
}: {
  name: string;
  photoUrl: string | null | undefined;
  className?: string;
}) {
  return (
    <Avatar className={cn("size-8", className)}>
      {photoUrl && <AvatarImage src={photoUrl} alt={name} className="object-cover" />}
      <AvatarFallback className="text-xs">{initials(name) || "?"}</AvatarFallback>
    </Avatar>
  );
}
