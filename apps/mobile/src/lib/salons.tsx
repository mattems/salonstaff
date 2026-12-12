/**
 * A salon account's salons (D-61), each with how many conversations its team hasn't read, for the
 * Messages badge and the app's icon. Loaded only for a salon's account: a job seeker's has none.
 */
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { api, type Schemas } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export type MySalon = Schemas['MySalonWithInbox'];

type SalonsContextValue = {
  /** Your salons (empty until loaded, and always for a job seeker). */
  salons: MySalon[];
  /** Conversations with messages your salons' teams haven't read. */
  salonUnread: number;
  refreshSalons: () => Promise<void>;
};

const SalonsContext = createContext<SalonsContextValue | null>(null);

export function useSalons(): SalonsContextValue {
  const value = use(SalonsContext);
  if (!value) throw new Error('useSalons must be used inside <SalonsProvider>');
  return value;
}

export function SalonsProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const salonAccount = user?.kind === 'salon';
  const userId = salonAccount ? user.id : null;
  // Whose they are, so someone else signing in never sees the last account's.
  const [loaded, setLoaded] = useState<{ userId: string; items: MySalon[] } | null>(null);

  const refreshSalons = useCallback(async () => {
    if (!userId) return;
    try {
      const { items } = await api.salon.salons();
      setLoaded({ userId, items });
    } catch {
      // Kept as they were; the next refresh tries again.
    }
  }, [userId]);

  // Again when a salon is added, claimed or joined (the account's own list grows).
  const count = user?.salons.length ?? 0;
  useEffect(() => {
    if (!userId) return;
    let current = true;
    api.salon
      .salons()
      .then(({ items }) => current && setLoaded({ userId, items }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId, count]);

  const salons = useMemo(
    () => (loaded && loaded.userId === userId ? loaded.items : []),
    [loaded, userId],
  );
  const value = useMemo<SalonsContextValue>(
    () => ({
      salons,
      salonUnread: salons.reduce((sum, s) => sum + s.unreadMessages, 0),
      refreshSalons,
    }),
    [salons, refreshSalons],
  );

  return <SalonsContext value={value}>{children}</SalonsContext>;
}
