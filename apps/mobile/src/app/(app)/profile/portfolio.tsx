import { PROFILE_LIMITS } from '@salonstaff/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ImageViewer } from '@/components/image-viewer';
import { profileSection } from '@/components/needs-profile';
import { PortfolioGrid } from '@/components/portfolio-grid';
import { Screen } from '@/components/screen';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type PortfolioItem, type UploadFile } from '@/lib/api';
import { pickImages } from '@/lib/pick-image';

export default profileSection(PortfolioScreen);

/** A photo they picked, waiting to be added, with its caption. */
type Picked = { file: UploadFile; caption: string };

function PortfolioScreen() {
  const theme = useTheme();
  const { data, error, loading, refreshing, reload, refresh, setData } = useMyProfile();
  const [viewing, setViewing] = useState<number | null>(null);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const items = data.portfolio;
  const room = PROFILE_LIMITS.portfolio - items.length;
  const full = room <= 0;

  function setItems(next: PortfolioItem[]) {
    setData((prev) => (prev ? { ...prev, portfolio: next } : prev));
  }

  /** Several from the library at once, up to the room left (D-13's limit). */
  async function choose() {
    setProblem(null);
    try {
      const { files, tooBig } = await pickImages(room);
      if (files.length) setPicked(files.map((file) => ({ file, caption: '' })));
      if (tooBig) {
        setProblem(
          tooBig === 1
            ? 'One photo was over 8MB, so it was left out.'
            : `${tooBig} photos were over 8MB, so they were left out.`,
        );
      }
    } catch (err) {
      setProblem(errorMessage(err));
    }
  }

  /** One at a time, in order: if one fails, it and the rest stay here to try again. */
  async function add() {
    setProblem(null);
    setBusy(true);
    let added = items;
    let left = picked;
    try {
      for (const next of picked) {
        const item = await api.addPortfolioPhoto(next.file, next.caption);
        added = [...added, item];
        left = left.slice(1);
        setItems(added);
        setPicked(left);
      }
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const setCaption = (index: number, caption: string) =>
    setPicked((prev) => prev.map((p, i) => (i === index ? { ...p, caption } : p)));
  const unpick = (index: number) => setPicked((prev) => prev.filter((_, i) => i !== index));

  function confirmRemove(index: number) {
    const item = items[index];
    if (!item) return;
    Alert.alert('Remove this photo?', item.caption ?? undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            setItems((await api.removePortfolioPhoto(item.id)).portfolio);
          } catch (err) {
            Alert.alert('Couldn’t remove it', errorMessage(err));
          }
        },
      },
    ]);
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {items.length ? (
        <View style={styles.section}>
          <PortfolioGrid items={items} onPressItem={setViewing} onLongPressItem={confirmRemove} />
          <Text variant="caption" color="textMuted">
            {`${items.length} of ${PROFILE_LIMITS.portfolio}. Hold a photo to remove it.`}
          </Text>
        </View>
      ) : null}
      {full ? null : (
        <Card>
          <Text variant="subheading">{room > 1 ? 'Add photos' : 'Add a photo'}</Text>
          {picked.length ? (
            <View style={styles.form}>
              {picked.map((p, index) => (
                <View key={`${p.file.uri ?? p.file.name}-${index}`} style={styles.pickedRow}>
                  {p.file.uri ? (
                    <Image
                      source={{ uri: p.file.uri }}
                      style={styles.preview}
                      contentFit="cover"
                      accessibilityLabel={`Photo ${index + 1} you picked`}
                    />
                  ) : null}
                  <View style={styles.flex}>
                    <TextField
                      label="Caption (optional)"
                      value={p.caption}
                      onChangeText={(text) => setCaption(index, text)}
                      maxLength={140}
                      placeholder="e.g. Lived-in blonde"
                      editable={!busy}
                    />
                  </View>
                  <Pressable
                    onPress={() => unpick(index)}
                    disabled={busy}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Don’t add photo ${index + 1}`}>
                    <Icon name="close" size={16} color={theme.textMuted} />
                  </Pressable>
                </View>
              ))}
              <Button
                title={picked.length === 1 ? 'Add photo' : `Add ${picked.length} photos`}
                icon="addPhoto"
                onPress={add}
                loading={busy}
              />
              <Button
                title="Choose again"
                variant="ghost"
                size="sm"
                disabled={busy}
                onPress={choose}
              />
            </View>
          ) : (
            <>
              <Button
                title={room > 1 ? 'Choose photos' : 'Choose a photo'}
                icon="camera"
                onPress={choose}
              />
              {room > 1 ? (
                <Text variant="caption" color="textMuted">
                  {`Pick up to ${room} from your library at once.`}
                </Text>
              ) : null}
            </>
          )}
          <ErrorBanner message={problem} />
        </Card>
      )}
      <ImageViewer items={items} index={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.three },
  flex: { flex: 1 },
  pickedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  section: { gap: Spacing.two },
  preview: { width: 72, height: 72, borderRadius: Radius.sm },
});
