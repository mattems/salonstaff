import { Progress } from "@salonstaff/ui/components/progress";
import { useEffect, useState } from "react";
import { useOpeningPage } from "@/lib/shown-page";

/** Quicker than this, the next page just appears: no bar flashes. */
const SHOW_AFTER_MS = 150;

/**
 * A thin bar along the top of the window while the next page loads, so a click is seen to have
 * worked: the page on screen stays put until the next one is ready, then changes in one go.
 */
export function NavigationProgress() {
  const opening = useOpeningPage();
  const [value, setValue] = useState<number | null>(null);

  useEffect(() => {
    if (!opening) {
      // Finished: fill the bar, then take it away.
      setValue((current) => (current === null ? null : 100));
      const hide = setTimeout(() => setValue(null), 200);
      return () => clearTimeout(hide);
    }
    let creep: ReturnType<typeof setInterval> | undefined;
    const show = setTimeout(() => {
      setValue(15);
      // Edges towards the end without reaching it: how long a page takes isn't known.
      creep = setInterval(
        () => setValue((current) => (current ?? 15) + (90 - (current ?? 15)) / 8),
        200,
      );
    }, SHOW_AFTER_MS);
    return () => {
      clearTimeout(show);
      clearInterval(creep);
    };
  }, [opening]);

  if (value === null) return null;
  return (
    <Progress
      value={value}
      aria-label="Loading the page"
      className="fixed inset-x-0 top-0 z-50 h-0.5 rounded-none bg-transparent"
    />
  );
}
