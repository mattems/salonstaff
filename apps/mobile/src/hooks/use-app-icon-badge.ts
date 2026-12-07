import { setBadgeCountAsync } from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * The number on the app's icon: their unread messages, as the Inbox and Messages tab badges add
 * up, so one icon covers both sides (D-20). Pushes set it while the app is closed or in the
 * background (the API's `unreadOnAppIcon`); this keeps it right while it's open, and clears it when
 * they sign out, as this layout unmounts. iOS shows it once notifications are allowed; Android
 * launchers that show counts do, the rest show a dot while a notification is in the shade.
 *
 * It's written again each time the app comes back, not only when the count changes: a push may
 * have set the icon while the count here stayed the same (say a message that arrived and was read
 * from its push), and the icon would keep the push's number.
 */
export function useAppIconBadge(count: number) {
  const latest = useRef(count);
  useEffect(() => {
    latest.current = count;
    setBadgeCountAsync(count).catch(() => {});
  }, [count]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setBadgeCountAsync(latest.current).catch(() => {});
    });
    return () => {
      sub.remove();
      setBadgeCountAsync(0).catch(() => {});
    };
  }, []);
}
