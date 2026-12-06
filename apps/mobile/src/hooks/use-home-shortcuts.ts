import * as QuickActions from 'expo-quick-actions';
import { type RouterAction, useQuickActionRouting } from 'expo-quick-actions/router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * What a long press on the app's icon offers a job seeker. Beside each, an SF Symbol on iOS and on
 * Android a drawable from `plugins/android-shortcut-icons.js`.
 */
const SEEKER_SHORTCUTS: RouterAction[] = [
  {
    id: 'profile',
    title: 'Your profile',
    icon: Platform.OS === 'ios' ? 'symbol:person.crop.circle' : 'shortcut_profile',
    params: { href: '/profile/view' },
  },
  {
    // Visibility and sharing: the QR code, the link to copy and the share sheet.
    id: 'share-profile',
    title: 'Share profile',
    icon: Platform.OS === 'ios' ? 'symbol:square.and.arrow.up' : 'shortcut_share',
    params: { href: '/profile/sharing' },
  },
];

/**
 * The shortcuts on the app's icon (a long press: Home Screen quick actions on iOS, app shortcuts
 * on Android), and opening their screen when one is tapped, also when it launches the app. Set
 * while they have a job seeker profile; cleared when they sign out, as this layout unmounts.
 */
export function useHomeShortcuts(hasProfile: boolean) {
  useQuickActionRouting();
  useEffect(() => {
    const quietly = (items: RouterAction[]) => QuickActions.setItems(items).catch(() => {});
    void quietly(hasProfile ? SEEKER_SHORTCUTS : []);
    return () => void quietly([]);
  }, [hasProfile]);
}
