import { useSyncExternalStore } from 'react';

import { useAuth } from '@/lib/auth';

/**
 * Whether the signed-in person has applied for a job or saved it comes with the job from the API
 * (`applied`, `saved`). This only holds what they've done in the app since, so a job just applied
 * for, saved or unsaved says so on every card at once, before the lists are next loaded.
 */
type Mark = {
  /** The application's ID when it's known, else whether there is one. */
  applied?: string | boolean;
  saved?: boolean;
};
type Marks = { owner: string | null; jobs: ReadonlyMap<string, Mark> };

const EMPTY: Marks = { owner: null, jobs: new Map() };
let marks: Marks = EMPTY;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What just happened to one job, or what its page has just loaded. */
export function noteJob(userId: string, jobId: string, state: Mark) {
  // Someone else's (after signing out and in) start again.
  const jobs = new Map(marks.owner === userId ? marks.jobs : undefined);
  const before = jobs.get(jobId);
  const next = { ...before, ...state };
  if (before && before.applied === next.applied && before.saved === next.saved) return;
  jobs.set(jobId, next);
  marks = { owner: userId, jobs };
  for (const listener of listeners) listener();
}

/** A job's marks: what the server said when it was loaded, unless something newer happened here. */
export function useJobMark(job: { id: string; applied: boolean; saved: boolean }): {
  applied: boolean;
  /** Their application, when this phone knows which it is. */
  applicationId: string | null;
  saved: boolean;
} {
  const { user } = useAuth();
  const current = useSyncExternalStore(subscribe, () => marks);
  const mark = user && current.owner === user.id ? current.jobs.get(job.id) : undefined;
  const applied = mark?.applied ?? job.applied;
  return {
    applied: applied !== false,
    applicationId: typeof applied === 'string' ? applied : null,
    saved: mark?.saved ?? job.saved,
  };
}
