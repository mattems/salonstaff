import { cn } from "@salonstaff/ui/lib/utils";
import type { ComponentProps } from "react";

/**
 * In place of `<CardContent>` for a table, as the last thing in a `<Card>`: rows and their lines
 * run the card's full width, the first and last columns line up with the card's title, and the
 * card ends one row's padding after the last row (not the card's own, larger, bottom padding).
 */
export function CardTable({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-table"
      className={cn(
        "-mb-(--card-spacing)",
        "[&_td:first-child]:pl-(--card-spacing) [&_th:first-child]:pl-(--card-spacing)",
        "[&_td:last-child]:pr-(--card-spacing) [&_th:last-child]:pr-(--card-spacing)",
        className,
      )}
      {...props}
    />
  );
}
