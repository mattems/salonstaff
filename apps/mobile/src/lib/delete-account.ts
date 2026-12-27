import { useState } from 'react';
import { Alert } from 'react-native';

import { api, errorMessage, type Me } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** "A", "A and B", "A, B and C". */
function listOf(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
}

/** What deleting the account does to each of their salons (`onAccountDeletion`), by name. */
function salonsOnDeletion(salons: Me['salons']) {
  const named = (fate: Me['salons'][number]['onAccountDeletion']) =>
    salons.filter((salon) => salon.onAccountDeletion === fate).map((salon) => salon.name);
  const deleted = named('deleted');
  const unclaimed = named('unclaimed');
  const kept = named('kept');
  const one = (names: string[]) => names.length === 1;
  return [
    deleted.length
      ? `${listOf(deleted)} will be deleted too, with ${one(deleted) ? 'its' : 'their'} jobs and applicants.`
      : null,
    unclaimed.length
      ? `${listOf(unclaimed)} ${one(unclaimed) ? 'goes back to being an unclaimed listing' : 'go back to being unclaimed listings'}.`
      : null,
    kept.length
      ? `${listOf(kept)} ${one(kept) ? 'stays with its other owners' : 'stay with their other owners'}, without you on the team.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Deleting the account, from Settings and from setting up (App Review, 5.1.1(v): an account can be
 * deleted before it's finished). `confirmDelete` says what goes and asks first; then they're
 * signed out.
 */
export function useDeleteAccount() {
  const { user, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);

  function confirmDelete() {
    if (!user || deleting) return;
    const salons = salonsOnDeletion(user.salons);
    const what =
      user.kind === 'salon'
        ? 'Your account and photo are deleted for good'
        : 'Your account, profile, photos, verification records, applications, messages and saved jobs are deleted for good';
    Alert.alert(
      'Delete your account?',
      `${what}, and you’re signed out everywhere.${salons ? ` ${salons}` : ''} This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await api.deleteAccount();
              await signOut({ revoke: false });
            } catch (err) {
              setDeleting(false);
              Alert.alert('Couldn’t delete account', errorMessage(err));
            }
          },
        },
      ],
    );
  }

  return { deleting, confirmDelete };
}
