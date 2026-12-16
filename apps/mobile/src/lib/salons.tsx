/**
 * A salon account's salons (D-61), each with how many conversations its team hasn't read, for the
 * Messages badge and the app's icon. Loaded only for a salon's account: a job seeker's has none.
 *
 * An account can be on several businesses (D-76), each with its own salons, team and bill. The app
 * works in one at a time: the Salon, Hiring and Messages tabs show its salons. Opening anything of
 * a salon's (a job, an applicant, a conversation, often from a notification) moves you into its
 * business, so you only switch by hand when going looking. Remembered on the phone, per account.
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
import { tokenStore } from '@/lib/token-store';

export type MySalon = Schemas['MySalonWithInbox'];

/** One of your businesses, as your salons in it say. */
export type MyBusiness = {
  id: string;
  name: string;
  role: 'owner' | 'manager';
  /** Conversations its salons' teams haven't read. */
  unread: number;
};

type SalonsContextValue = {
  /** The salons you reach in the business you're working in (empty until loaded). */
  salons: MySalon[];
  /** Every salon you reach, in every business. */
  allSalons: MySalon[];
  /** Every business you're on, the first you joined first. */
  businesses: MyBusiness[];
  /** The one you're working in: null before you're on one. */
  business: MyBusiness | null;
  /** Work in this business from now on. */
  switchBusiness: (businessId: string) => void;
  /** Work in this salon's business: what opening one of its jobs or conversations does. */
  enterSalon: (salonId: string) => void;
  /** Conversations with messages the current business's teams haven't read. */
  salonUnread: number;
  /** The same, in every business: the number on the app's icon. */
  allUnread: number;
  refreshSalons: () => Promise<void>;
};

const SalonsContext = createContext<SalonsContextValue | null>(null);

export function useSalons(): SalonsContextValue {
  const value = use(SalonsContext);
  if (!value) throw new Error('useSalons must be used inside <SalonsProvider>');
  return value;
}

/** Moves into this salon's business while its screen is open (D-76). */
export function useEnterSalon(salonId: string | undefined) {
  const { enterSalon } = useSalons();
  useEffect(() => {
    if (salonId) enterSalon(salonId);
  }, [salonId, enterSalon]);
}

/** A salon's business: from your list, or asked for when the list hasn't got it yet. */
export async function businessOf(salonId: string, known: MySalon[]): Promise<string> {
  const listed = known.find((s) => s.id === salonId)?.business?.id;
  if (listed) return listed;
  const salon = await api.salon.salon(salonId);
  if (!salon.business) throw new Error('That salon isn’t one of yours');
  return salon.business.id;
}

const storeKey = (userId: string) => `business.${userId}`;

export function SalonsProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const salonAccount = user?.kind === 'salon';
  const userId = salonAccount ? user.id : null;
  // Whose they are, so someone else signing in never sees the last account's.
  const [loaded, setLoaded] = useState<{ userId: string; items: MySalon[] } | null>(null);
  const [chosen, setChosen] = useState<{ userId: string; businessId: string } | null>(null);
  // A salon opened before the list has it (just joined, or not loaded yet).
  const [entering, setEntering] = useState<string | null>(null);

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

  useEffect(() => {
    if (!userId) return;
    let current = true;
    tokenStore
      .get(storeKey(userId))
      .then((businessId) => current && businessId && setChosen({ userId, businessId }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId]);

  const allSalons = useMemo(
    () => (loaded && loaded.userId === userId ? loaded.items : []),
    [loaded, userId],
  );

  const businesses = useMemo(() => {
    const found = new Map<string, MyBusiness>();
    for (const salon of allSalons) {
      if (!salon.business) continue;
      const known = found.get(salon.business.id);
      if (known) known.unread += salon.unreadMessages;
      else {
        found.set(salon.business.id, {
          ...salon.business,
          role: salon.role,
          unread: salon.unreadMessages,
        });
      }
    }
    return [...found.values()];
  }, [allSalons]);

  const switchBusiness = useCallback(
    (businessId: string) => {
      if (!userId) return;
      setChosen((was) =>
        was?.userId === userId && was.businessId === businessId ? was : { userId, businessId },
      );
      void tokenStore.set(storeKey(userId), businessId).catch(() => {});
    },
    [userId],
  );

  const enterSalon = useCallback((salonId: string) => setEntering(salonId), []);
  useEffect(() => {
    if (!entering) return;
    const businessId = allSalons.find((s) => s.id === entering)?.business?.id;
    if (!businessId) return;
    setEntering(null);
    switchBusiness(businessId);
  }, [entering, allSalons, switchBusiness]);

  const business = useMemo(
    () =>
      businesses.find((b) => chosen?.userId === userId && b.id === chosen.businessId) ??
      businesses[0] ??
      null,
    [businesses, chosen, userId],
  );

  const value = useMemo<SalonsContextValue>(() => {
    const salons = business
      ? allSalons.filter((s) => s.business?.id === business.id)
      : allSalons;
    return {
      salons,
      allSalons,
      businesses,
      business,
      switchBusiness,
      enterSalon,
      salonUnread: salons.reduce((sum, s) => sum + s.unreadMessages, 0),
      allUnread: allSalons.reduce((sum, s) => sum + s.unreadMessages, 0),
      refreshSalons,
    };
  }, [allSalons, businesses, business, switchBusiness, enterSalon, refreshSalons]);

  return <SalonsContext value={value}>{children}</SalonsContext>;
}
