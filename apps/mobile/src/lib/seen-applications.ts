import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

/**
 * When the salon had last moved each application on (`statusChangedAt`, '' for not yet) as its
 * owner last opened it, kept on the phone, so the Applications list can mark the ones a salon has
 * moved on since ("Updated"). The API only counts them (`applicationUpdates`).
 */
type Seen = Readonly<Record<string, string>>;
type Listed = { id: string; statusChangedAt: string | null };

let cache: { userId: string; seen: Seen } | null = null;
const listeners = new Set<() => void>();

const fileFor = (userId: string) => new File(Paths.document, `seen-applications-${userId}.json`);

function load(userId: string): Seen {
  if (cache?.userId === userId) return cache.seen;
  let seen: Seen = {};
  try {
    const file = fileFor(userId);
    if (file.exists) seen = JSON.parse(file.textSync()) as Seen;
    // An earlier version kept statuses here: start again rather than mark everything.
    if (Object.values(seen).some((at) => at !== '' && !/^\d/.test(at))) seen = {};
  } catch {
    // Unreadable: start again, nothing is marked.
  }
  cache = { userId, seen };
  return seen;
}

function save(userId: string, seen: Seen) {
  cache = { userId, seen };
  for (const listener of listeners) listener();
  try {
    const file = fileFor(userId);
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(seen));
  } catch {
    // The marks are an extra: without the file they last until the app closes.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** They opened this application (or just sent it): it is as they last saw it. */
export function markApplicationSeen(userId: string, { id, statusChangedAt }: Listed) {
  const seen = load(userId);
  const at = statusChangedAt ?? '';
  if (seen[id] === at) return;
  save(userId, { ...seen, [id]: at });
}

/** The salon has moved it on since they last opened it. */
export function isUpdated(seen: Seen, { id, statusChangedAt }: Listed) {
  return seen[id] !== undefined && seen[id] !== (statusChangedAt ?? '');
}

/**
 * Their applications, as just listed: one not met before counts as seen as it is now, and ones no
 * longer listed are forgotten.
 */
export function noteListedApplications(userId: string, items: readonly Listed[]) {
  const seen = load(userId);
  const next: Record<string, string> = {};
  let changed = Object.keys(seen).length !== items.length;
  for (const item of items) {
    const before = seen[item.id];
    next[item.id] = before ?? item.statusChangedAt ?? '';
    if (before === undefined) changed = true;
  }
  if (changed) save(userId, next);
}

/** What was last seen, for `isUpdated`. */
export function useSeenApplications(userId: string): Seen {
  return useSyncExternalStore(subscribe, () => load(userId));
}
