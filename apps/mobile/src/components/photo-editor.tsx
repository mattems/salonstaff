import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ProfilePhoto } from '@/components/profile-photo';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { api, errorMessage } from '@/lib/api';
import { pickImage } from '@/lib/pick-image';

/**
 * Choose, replace or remove your picture (D-31): a job seeker's profile photo, or the account's for
 * a salon's team. The API puts it in the right place; `onChange` gets the new address.
 */
export function PhotoEditor({
  photoUrl,
  firstName,
  lastName,
  fallback,
  hint,
  onChange,
}: {
  photoUrl: string | null;
  firstName?: string | null;
  lastName?: string | null;
  fallback?: string | null;
  hint: string;
  onChange: (photoUrl: string | null) => void;
}) {
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function choose() {
    setProblem(null);
    try {
      const file = await pickImage({ square: true });
      if (!file) return;
      setBusy('upload');
      onChange((await api.uploadPhoto(file)).photoUrl);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function confirmRemove() {
    Alert.alert('Remove your photo?', 'Your initials show in its place.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void remove() },
    ]);
  }

  async function remove() {
    setProblem(null);
    setBusy('remove');
    try {
      onChange((await api.removePhoto()).photoUrl);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card style={styles.card}>
      <ProfilePhoto
        photoUrl={photoUrl}
        firstName={firstName}
        lastName={lastName}
        fallback={fallback}
        size={144}
      />
      <Text variant="small" color="textSecondary" style={styles.center}>
        {hint}
      </Text>
      <ErrorBanner message={problem} />
      <View style={styles.buttons}>
        <Button
          title={photoUrl ? 'Choose a new photo' : 'Choose a photo'}
          icon="camera"
          loading={busy === 'upload'}
          disabled={busy !== null}
          onPress={choose}
        />
        {photoUrl ? (
          <Button
            title="Remove"
            variant="ghost"
            loading={busy === 'remove'}
            disabled={busy !== null}
            onPress={confirmRemove}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center' },
  center: { textAlign: 'center' },
  buttons: { alignSelf: 'stretch', gap: 8 },
});
