import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { useRequest } from '@/hooks/use-request';
import { api, type MyProfile } from '@/lib/api';

/**
 * The newest profile the app knows of: the last one loaded, or the one a save or delete answered
 * with. Every screen showing the profile follows it, so a change made on one screen is on the
 * screen underneath at once, not when its own refetch lands.
 */
let latest: MyProfile | null = null;
/** Counts the changes made here, so a fetch that started before one doesn't undo it. */
let version = 0;
const listeners = new Set<() => void>();

function publish(profile: MyProfile) {
  latest = profile;
  version += 1;
  for (const listener of listeners) listener();
}

async function fetchMyProfile(): Promise<MyProfile> {
  const before = version;
  const profile = await api.profile();
  // Something was saved while this was on its way: what it brought is from before that.
  if (version === before || !latest) publish(profile);
  return profile;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The whole profile a save or delete answered with (the API sends it back): every screen showing
 * the profile has it straight away.
 */
export function publishMyProfile(profile: MyProfile) {
  publish(profile);
}

/** Changes the profile every screen shows (a photo just added, say). Nothing to change before it has loaded. */
export function updateMyProfile(change: (profile: MyProfile) => MyProfile) {
  if (latest) publish(change(latest));
}

/**
 * Your full profile (GET /v1/me/profile), fresh each time the screen comes into view. `data` is the
 * newest profile any screen has (once this one has loaded its own), and `setData` changes it for all
 * of them.
 */
export function useMyProfile() {
  const request = useRequest(fetchMyProfile, { refetchOnFocus: true });
  const shared = useSyncExternalStore(subscribe, () => latest);
  // Not before this screen's own load: what's there could be from another account's session.
  const data = request.data === undefined ? undefined : (shared ?? request.data);
  const setData = useCallback(
    (updater: (prev: MyProfile | undefined) => MyProfile | undefined) => {
      const next = updater(latest ?? undefined);
      if (next) publish(next);
    },
    [],
  );
  return { ...request, data, setData };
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
