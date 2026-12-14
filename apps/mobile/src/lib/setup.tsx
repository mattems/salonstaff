/**
 * Setting up a new job seeker (D-24): one question per screen after their first code, gathered here
 * and saved as their profile once the required ones are answered (at work rights). Their email
 * (D-41) is the exception: it's saved when its code is confirmed. Photo, notifications and Face ID
 * follow, each one skippable; then "You're in", which points them at finishing their profile.
 * Until the profile is saved the answers are also kept on this phone (`setup-draft.ts`), so closing
 * the app part-way doesn't lose them.
 */
import {
  type AuState,
  type JobRole,
  offeredRoles,
  RIGHT_TO_WORK,
  type RightToWork,
  seekerProfileSchema,
} from '@salonstaff/shared';
import { type Href, useRouter } from 'expo-router';
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useBiometricLock } from '@/lib/biometric-lock';
import { givenName } from '@/lib/format';
import { pushAvailable } from '@/lib/push-notifications';
import { clearSetupDraft, loadSetupDraft, saveSetupDraft } from '@/lib/setup-draft';

export type SetupStep =
  | 'name'
  | 'email'
  | 'work'
  | 'where'
  | 'rights'
  | 'photo'
  | 'notifications'
  | 'face-id';

const ALL_STEPS: SetupStep[] = [
  'name',
  'email',
  'work',
  'where',
  'rights',
  'photo',
  'notifications',
  'face-id',
];

const HREFS: Record<SetupStep, Href> = {
  name: '/setup/name',
  email: '/setup/email',
  work: '/setup/work',
  where: '/setup/where',
  rights: '/setup/rights',
  photo: '/setup/photo',
  notifications: '/setup/notifications',
  'face-id': '/setup/face-id',
};

export type SetupDraft = {
  firstName: string;
  lastName: string;
  /** Their email once its code is confirmed (it's on the account from then on). */
  email: string;
  roles: JobRole[];
  yearsExperience: number;
  suburb: string;
  postcode: string;
  state: AuState | undefined;
  /** How far they'd travel, in km (saved with their details). */
  travelKm: number | undefined;
  rightToWork: RightToWork | undefined;
};

type SetupContextValue = {
  draft: SetupDraft;
  update: (changes: Partial<SetupDraft>) => void;
  /** The steps this phone shows (no notifications or Face ID where it can't have them). */
  steps: SetupStep[];
  /** On to the step after this one, or to "You're in" after the last. */
  next: (from: SetupStep) => void;
  /** Saves the profile from the draft (and how far they'd travel). Throws what the API says. */
  saveProfile: () => Promise<void>;
};

/**
 * What `setup-draft.ts` kept, read back with care: only answers of the right shape, and only the
 * roles in `roles` (those offered now: one retired or removed since is dropped).
 */
function savedAnswers(
  saved: Partial<Record<keyof SetupDraft, unknown>>,
  roles: readonly JobRole[],
): Partial<SetupDraft> {
  const out: Partial<SetupDraft> = {};
  if (typeof saved.firstName === 'string') out.firstName = saved.firstName;
  if (typeof saved.lastName === 'string') out.lastName = saved.lastName;
  if (Array.isArray(saved.roles)) {
    out.roles = saved.roles.filter((r): r is JobRole => typeof r === 'string' && roles.includes(r));
  }
  if (typeof saved.yearsExperience === 'number') out.yearsExperience = saved.yearsExperience;
  // A postcode only with the suburb it found; a partly typed one is looked up again anyway.
  if (
    typeof saved.postcode === 'string' &&
    typeof saved.suburb === 'string' &&
    (saved.state === undefined || typeof saved.state === 'string')
  ) {
    out.postcode = saved.postcode;
    out.suburb = saved.suburb;
    out.state = saved.state as AuState | undefined;
  }
  if (typeof saved.travelKm === 'number') out.travelKm = saved.travelKm;
  if (RIGHT_TO_WORK.some((r) => r.value === saved.rightToWork))
    out.rightToWork = saved.rightToWork as RightToWork;
  return out;
}

const SetupContext = createContext<SetupContextValue | null>(null);

export function useSetup(): SetupContextValue {
  const value = use(SetupContext);
  if (!value) throw new Error('useSetup must be used inside <SetupProvider>');
  return value;
}

export function SetupProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const { kind } = useBiometricLock();
  // Asked once, for an account with no email yet (D-41). Fixed when setting up starts, so adding
  // it doesn't take the step out from under them.
  const [askEmail] = useState(() => !user?.email);
  // The roles an answer kept on the phone may have (D-72): those not retired, and any their profile
  // already has.
  const [roleValues] = useState(() =>
    offeredRoles(user?.jobRoles ?? [], user?.profile?.roles).map((r) => r.value),
  );
  const [draft, setDraft] = useState<SetupDraft>(() => {
    const [first = '', ...rest] = givenName(user?.name).split(' ');
    return {
      firstName: user?.profile?.firstName ?? first,
      lastName: user?.profile?.lastName ?? rest.join(' '),
      email: '',
      roles: user?.profile?.roles ?? [],
      yearsExperience: user?.profile?.yearsExperience ?? 0,
      suburb: user?.profile?.suburb ?? '',
      postcode: user?.profile?.postcode ?? '',
      state: user?.profile?.state,
      travelKm: undefined,
      rightToWork: user?.profile?.rightToWork,
    };
  });

  // Answers from last time, if the app was closed part-way. The steps wait for them, so nothing
  // typed in the meantime is overwritten.
  const userId = user?.id;
  const [restored, setRestored] = useState(false);
  const finished = useRef(false);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void loadSetupDraft<SetupDraft>(userId).then((saved) => {
      if (!alive) return;
      if (saved) setDraft((d) => ({ ...d, ...savedAnswers(saved, roleValues) }));
      setRestored(true);
    });
    return () => {
      alive = false;
    };
  }, [userId, roleValues]);
  useEffect(() => {
    if (!restored || !userId || finished.current) return;
    // Not the email: once confirmed it's on the account, and its step isn't shown again.
    void saveSetupDraft(userId, { ...draft, email: undefined });
  }, [restored, userId, draft]);

  const steps = useMemo(
    () =>
      ALL_STEPS.filter(
        (s) =>
          (s !== 'email' || askEmail) &&
          (s !== 'notifications' || pushAvailable) &&
          (s !== 'face-id' || kind !== null),
      ),
    [askEmail, kind],
  );

  const update = useCallback(
    (changes: Partial<SetupDraft>) => setDraft((d) => ({ ...d, ...changes })),
    [],
  );

  // A double tap on Continue (or the keyboard's Next with it) moves on once.
  const lastNext = useRef<{ from: SetupStep; at: number } | null>(null);
  const next = useCallback(
    (from: SetupStep) => {
      const now = Date.now();
      if (lastNext.current?.from === from && now - lastNext.current.at < 700) return;
      lastNext.current = { from, at: now };
      const after = steps[steps.indexOf(from) + 1];
      // Done: how complete their profile is, and the push to finish it.
      router.push(after ? HREFS[after] : '/setup/done');
    },
    [steps, router],
  );

  const saveProfile = useCallback(async () => {
    const input = seekerProfileSchema.parse({
      firstName: draft.firstName,
      lastName: draft.lastName,
      suburb: draft.suburb,
      state: draft.state,
      postcode: draft.postcode,
      roles: draft.roles,
      yearsExperience: draft.yearsExperience,
      rightToWork: draft.rightToWork,
      openToWork: true,
    });
    await api.saveProfile(input);
    if (draft.travelKm !== undefined) await api.saveDetails({ travelKm: draft.travelKm });
    // Saved for real now: nothing left to keep on the phone.
    finished.current = true;
    await clearSetupDraft();
    await refresh();
  }, [draft, refresh]);

  const value = useMemo<SetupContextValue>(
    () => ({ draft, update, steps, next, saveProfile }),
    [draft, update, steps, next, saveProfile],
  );
  return <SetupContext value={value}>{restored ? children : null}</SetupContext>;
}
