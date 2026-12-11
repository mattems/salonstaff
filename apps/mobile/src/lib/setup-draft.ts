import { tokenStore } from '@/lib/token-store';

const KEY = 'salonstaff.setup-draft';

/**
 * The answers given so far while setting up, kept on this phone so closing the app doesn't lose
 * them. Stored with whose they are; cleared once the profile is saved, and on signing out.
 */
export async function loadSetupDraft<T>(userId: string): Promise<Partial<T> | null> {
  try {
    const raw = await tokenStore.get(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { userId?: string; draft?: Partial<T> };
    return saved.userId === userId && saved.draft && typeof saved.draft === 'object'
      ? saved.draft
      : null;
  } catch {
    return null;
  }
}

export async function saveSetupDraft(userId: string, draft: unknown): Promise<void> {
  try {
    await tokenStore.set(KEY, JSON.stringify({ userId, draft }));
  } catch {
    // Only a convenience: they can answer again.
  }
}

export async function clearSetupDraft(): Promise<void> {
  try {
    await tokenStore.remove(KEY);
  } catch {
    // Another account's answers are never read back (see `loadSetupDraft`).
  }
}
