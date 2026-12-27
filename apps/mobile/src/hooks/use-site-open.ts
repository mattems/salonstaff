import { useEffect, useState } from 'react';

import { siteUrl } from '@/lib/config';

/** Found open since the app was launched: it doesn't close again, so it isn't asked twice. */
let open = false;

/**
 * Whether the website is open to everyone. While it shows its holding page (D-37) every job link
 * redirects to `/`, so the app doesn't offer to share one. Asked of the website itself, so sharing
 * comes back by itself when it opens, without a new build. False until it answers.
 */
export function useSiteOpen(): boolean {
  const [isOpen, setIsOpen] = useState(open);
  useEffect(() => {
    if (open) return;
    let current = true;
    fetch(siteUrl('/jobs'), { method: 'HEAD', credentials: 'omit' })
      .then((res) => {
        // Where it ended up, after any redirect.
        open = res.ok && new URL(res.url).pathname !== '/';
        if (current) setIsOpen(open);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  return isOpen;
}
