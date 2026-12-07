import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { type PushStatus, pushStatus } from '@/lib/push-notifications';

/**
 * Whether this phone gets the app's pushes (`pushStatus`), null until known. Read again when the
 * screen comes into view and when the app comes back from the phone's settings.
 */
export function usePushStatus(): { status: PushStatus | null; check: () => void } {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const check = useCallback(() => {
    void pushStatus().then(setStatus);
  }, []);
  useFocusEffect(check);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [check]);
  return { status, check };
}
