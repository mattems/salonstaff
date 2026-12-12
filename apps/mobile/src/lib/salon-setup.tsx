/**
 * Adding a salon in the app (D-61), as the website's wizard does it (D-22): your name if the
 * account has none, then "Find your salon" (its name and postcode), then claiming the listing
 * that's already in the directory or adding a new salon, then its logo and cover photo. The steps
 * share what was searched for, what was found and the listing being claimed.
 */
import { useRouter } from 'expo-router';
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useMemo,
  useState,
} from 'react';

import type { SalonMatch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { givenName } from '@/lib/format';
import { useSalons } from '@/lib/salons';

export type SalonSetupStep = 'name' | 'find' | 'confirm' | 'pictures';

export type SalonQuery = { name: string; postcode: string };

/** The listing being claimed: a match, or the one a new salon's ABN turned out to belong to. */
export type Listing = {
  id: string;
  name: string;
  suburb: string;
  state: string;
  postcode: string;
  logoUrl: string | null;
};

type SalonSetupValue = {
  /** "2 of 4", for a step's bars. */
  progress: (step: SalonSetupStep) => { index: number; total: number };
  /** The account's first salon: no way out but signing out (or putting it off). */
  first: boolean;
  /** The account has no name of its own yet: the name step comes first. */
  askName: boolean;
  query: SalonQuery | null;
  matches: SalonMatch[];
  found: (query: SalonQuery, matches: SalonMatch[]) => void;
  listing: Listing | null;
  setListing: (listing: Listing) => void;
  /** Done: the account and its salons are loaded again, and the setup closes. */
  finish: () => Promise<void>;
};

const SalonSetupContext = createContext<SalonSetupValue | null>(null);

export function useSalonSetup(): SalonSetupValue {
  const value = use(SalonSetupContext);
  if (!value) throw new Error('useSalonSetup must be used inside <SalonSetupProvider>');
  return value;
}

export function SalonSetupProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const { refreshSalons } = useSalons();
  // Fixed when it starts, so finishing a step doesn't change the steps under them.
  const [first] = useState(() => !user?.salons.length);
  const [askName] = useState(() => !givenName(user?.name));
  const [query, setQuery] = useState<SalonQuery | null>(null);
  const [matches, setMatches] = useState<SalonMatch[]>([]);
  const [listing, setListing] = useState<Listing | null>(null);

  const steps = useMemo<SalonSetupStep[]>(
    () => (askName ? ['name', 'find', 'confirm', 'pictures'] : ['find', 'confirm', 'pictures']),
    [askName],
  );
  const progress = useCallback(
    (step: SalonSetupStep) => ({ index: steps.indexOf(step), total: steps.length }),
    [steps],
  );

  const found = useCallback((next: SalonQuery, items: SalonMatch[]) => {
    setQuery(next);
    setMatches(items);
  }, []);

  const finish = useCallback(async () => {
    await Promise.all([refresh(), refreshSalons()]);
    // The first salon: Hiring, to post its first job. Another: the Account tab it was added from,
    // with the new salon in its list.
    router.dismissTo(first ? '/hiring' : '/salon');
  }, [first, refresh, refreshSalons, router]);

  const value = useMemo<SalonSetupValue>(
    () => ({
      progress,
      first,
      askName,
      query,
      matches,
      found,
      listing,
      setListing,
      finish,
    }),
    [progress, first, askName, query, matches, found, listing, finish],
  );
  return <SalonSetupContext value={value}>{children}</SalonSetupContext>;
}
