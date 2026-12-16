import { useEffect, useState } from "react";

/**
 * Whether a media query matches, kept current as the window changes. Undefined until the page is
 * in a browser (the server can't know), so a caller can wait rather than show the wrong layout.
 */
export function useMediaQuery(query: string): boolean | undefined {
  const [matches, setMatches] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}
