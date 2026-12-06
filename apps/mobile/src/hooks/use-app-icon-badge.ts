import { setBadgeCountAsync } from 'expo-notifications';
import { useEffect } from 'react';

/**
 * The number on the app's icon: their unread messages, as the Inbox and Messages tab badges add
 * up, so one icon covers both sides (D-20). Pushes set it while the app is closed (the API's
 * `unreadOnAppIcon`); this keeps it right while it's open, and clears it when they sign out, as
 * this layout unmounts. iOS shows it once notifications are allowed; Android launchers that show
 * counts do, the rest show a dot while a notification is in the shade.
 */
export function useAppIconBadge(count: number) {
  useEffect(() => {
    setBadgeCountAsync(count).catch(() => {});
  }, [count]);
  useEffect(
    () => () => {
      setBadgeCountAsync(0).catch(() => {});
    },
    [],
  );
}
