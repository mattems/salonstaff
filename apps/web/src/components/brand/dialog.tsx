/**
 * The brand's dialog (D-60, D-63), as the job ad's apply form and the contact form have it: bone,
 * a round close button and the serif title. Put it inside shadcn's `Dialog`.
 */
import { DialogClose, DialogContent } from "@salonstaff/ui/components/dialog";
import { cn } from "@salonstaff/ui/lib/utils";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export function BrandDialogContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <DialogContent
      showCloseButton={false}
      className={cn(
        "max-h-[92dvh] gap-0 overflow-y-auto rounded-[28px] bg-bone p-6 text-stone-900 ring-hairline sm:max-w-[560px] sm:p-7",
        className,
      )}
    >
      <DialogClose
        aria-label="Close"
        className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-bone-muted text-stone-900 hover:bg-hairline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40 sm:top-6 sm:right-6"
      >
        <X className="size-4" strokeWidth={2.4} aria-hidden />
      </DialogClose>
      {children}
    </DialogContent>
  );
}

/** For `DialogTitle` and `DialogDescription` in a `BrandDialogContent`. */
export const BRAND_DIALOG_TITLE =
  "pr-10 font-display font-normal text-[34px] leading-[1.1] sm:text-4xl";
export const BRAND_DIALOG_DESCRIPTION = "mt-1 text-[15px] text-stone-600";
