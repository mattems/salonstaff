import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

/**
 * Asks before leaving a form with unsaved changes (back button or swipe). After saving, call the
 * returned `leave` before navigating away, so the question doesn't get in the way.
 */
export function useDiscardPrompt(unsaved: boolean): () => void {
  const [left, setLeft] = useState(false);
  const allow = usePreventRemove(unsaved && !left, ({ repeat }) => {
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeft(true);
          repeat();
        },
      },
    ]);
  });
  return () => {
    setLeft(true);
    allow();
  };
}
