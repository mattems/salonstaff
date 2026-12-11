import { ActionSheetIOS, Alert, Platform } from 'react-native';

export type SheetAction = {
  label: string;
  onPress: () => void;
  /** Removing or ending something: red. */
  destructive?: boolean;
};

/**
 * A few things to do with one item, as the phone shows them: an action sheet on iOS, a dialog on
 * Android (which holds two actions beside Cancel, so keep it to two).
 */
export function showActions(title: string, actions: SheetAction[], message?: string) {
  if (Platform.OS === 'ios') {
    const destructive = actions.findIndex((a) => a.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        message,
        options: [...actions.map((a) => a.label), 'Cancel'],
        cancelButtonIndex: actions.length,
        destructiveButtonIndex: destructive >= 0 ? destructive : undefined,
      },
      (i) => actions[i]?.onPress(),
    );
    return;
  }
  // Android stacks the buttons last first: reversed, the first action is on top.
  Alert.alert(
    title,
    message,
    [
      { text: 'Cancel', style: 'cancel' as const },
      ...actions
        .slice(0, 2)
        .reverse()
        .map((a) => ({
          text: a.label,
          style: a.destructive ? ('destructive' as const) : ('default' as const),
          onPress: a.onPress,
        })),
    ],
    { cancelable: true },
  );
}
