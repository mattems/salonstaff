import { Alert } from 'react-native';

import { tokenStore } from '@/lib/token-store';

/** What's agreed to is in the name: ask again (a new name) if what we send changes. */
const keyFor = (userId: string) => `ai-write-allowed.${userId}`;

/** What "Write with AI" sends, and to whom: in the sheet, and when asking. */
export const AI_WRITE_SENDS =
  'your first name, roles, experience, skills, qualifications, suburb and what your referees wrote';

/**
 * Asks before the first time someone's profile goes to Anthropic (D-26; App Review, 5.1.2(i)),
 * and remembers a yes on this phone, for this account. A no isn't kept: they're asked again if
 * they press the button again. Nothing is sent until this answers true.
 */
export async function allowAiWriting(userId: string): Promise<boolean> {
  const allowed = await tokenStore.get(keyFor(userId)).catch(() => null);
  if (allowed) return true;
  const yes = await new Promise<boolean>((resolve) =>
    Alert.alert(
      'Send your work details to Anthropic?',
      `Claude, an AI model made by Anthropic, a company in the United States, writes your draft. We send it ${AI_WRITE_SENDS}. Anthropic doesn’t use it to train its models.`,
      [
        { text: 'Don’t allow', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Allow', onPress: () => resolve(true) },
      ],
      { cancelable: false },
    ),
  );
  // Not saved: they're only asked again next time.
  if (yes) await tokenStore.set(keyFor(userId), 'yes').catch(() => {});
  return yes;
}
