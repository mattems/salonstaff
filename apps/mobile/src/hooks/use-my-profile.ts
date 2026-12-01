import { useEffect, useSyncExternalStore } from 'react';

import { useRequest } from '@/hooks/use-request';
import { api, type MyProfile } from '@/lib/api';

/** The last profile any screen loaded, for the tab bar (its photo, and whether there's more to do). */
let latest: MyProfile | null = null;
const listeners = new Set<() => void>();

async function fetchMyProfile(): Promise<MyProfile> {
  const profile = await api.profile();
  latest = profile;
  for (const listener of listeners) listener();
  return profile;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Your full profile (GET /v1/me/profile), fresh each time the screen comes into view. */
export function useMyProfile() {
  return useRequest(fetchMyProfile, { refetchOnFocus: true });
}

/**
 * The last profile any screen loaded, without a screen of its own: loaded again whenever `version`
 * changes (the signed-in user's profile changed). Null until loaded, or when `enabled` is false.
 */
export function useLatestMyProfile(enabled: boolean, version: string): MyProfile | null {
  const profile = useSyncExternalStore(subscribe, () => latest);
  useEffect(() => {
    // The tab bar's dot and photo are extras: if it fails, the screens say so.
    if (enabled) fetchMyProfile().catch(() => {});
  }, [enabled, version]);
  return enabled ? profile : null;
}
