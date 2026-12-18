import { type ReactNode, useState } from "react";

/**
 * Contact details (an email address, a mobile), blurred until clicked: so they don't show on a
 * shared or overlooked screen. Shown again, they stay shown on this page.
 */
export function Private(props: { children: ReactNode; label: string }) {
  const [shown, setShown] = useState(false);
  if (shown) return <span>{props.children}</span>;
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      title={`Show their ${props.label}`}
      aria-label={`Show their ${props.label}`}
      className="cursor-pointer select-none rounded-sm blur-sm transition-[filter] hover:blur-[3px]"
    >
      {props.children}
    </button>
  );
}
