import { useSyncExternalStore } from 'react';

import { useRequest } from '@/hooks/use-request';
import { api, type MyEndorsement } from '@/lib/api';

/**
 * The newest list of endorsements the app knows of, as `use-my-profile` keeps the profile: the list
 * under the "ask" sheet has the new request the moment it's sent, not when its refetch lands.
 */
let latest: MyEndorsement[] | null = null;
let version = 0;
const listeners = new Set<() => void>();

function publish(items: MyEndorsement[]) {
  latest = items;
  version += 1;
  for (const listener of listeners) listener();
}

async function fetchMyEndorsements() {
  const before = version;
  const list = await api.endorsements();
  // A request sent while this was on its way isn't in it: keep what's here until the next load.
  if (version === before || !latest) publish(list.items);
  return list;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A request just sent (the API answers with it): on the list straight away. */
export function addMyEndorsement(item: MyEndorsement) {
  if (latest) publish([...latest.filter((e) => e.id !== item.id), item]);
}

/** Your endorsements and requests (GET /v1/me/endorsements), fresh each time the screen comes into view. */
export function useMyEndorsements() {
  const request = useRequest(fetchMyEndorsements, { refetchOnFocus: true });
  const shared = useSyncExternalStore(subscribe, () => latest);
  // Not before this screen's own load: what's there could be from another account's session.
  const data = request.data === undefined ? undefined : { ...request.data, items: shared ?? request.data.items };
  return { ...request, data };
}
