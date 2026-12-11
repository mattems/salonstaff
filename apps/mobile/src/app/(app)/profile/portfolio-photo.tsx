import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormToolbar } from '@/components/form-toolbar';
import { ImageViewer } from '@/components/image-viewer';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorBanner, ErrorView, LoadingView } from '@/components/state-views';
import { TextField } from '@/components/text-field';
import { Radius } from '@/constants/theme';
import { useDiscardPrompt } from '@/hooks/use-discard-prompt';
import { publishMyProfile, updateMyProfile, useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type PortfolioItem } from '@/lib/api';
import { mediaUrl } from '@/lib/config';
import { countHint } from '@/lib/profile-details';

export default profileSection(PortfolioPhotoScreen);

/** A sheet for one portfolio photo (`id`): change its caption, or delete it. */
function PortfolioPhotoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useMyProfile();
  const [deleted, setDeleted] = useState<PortfolioItem | null>(null);
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  // The photo just deleted here stays on the sheet while it closes.
  const item = data.portfolio.find((p) => p.id === id) ?? deleted;
  if (!item) return <ErrorView message="That photo isn’t in your portfolio any more." />;
  return <PhotoForm item={item} onDeleted={() => setDeleted(item)} />;
}

function PhotoForm({ item, onDeleted }: { item: PortfolioItem; onDeleted: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const [caption, setCaption] = useState(item.caption ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const changed = caption.trim() !== (item.caption ?? '');
  const leave = useDiscardPrompt(changed);

  async function save() {
    setProblem(null);
    setBusy(true);
    try {
      const saved = await api.updatePortfolioPhoto(item.id, caption.trim() || null);
      // On the grid underneath straight away.
      updateMyProfile((full) => ({
        ...full,
        portfolio: full.portfolio.map((p) => (p.id === saved.id ? saved : p)),
      }));
      leave();
      router.back();
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    Alert.alert('Delete this photo?', 'It comes off your profile.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setProblem(null);
          setBusy(true);
          try {
            const after = await api.removePortfolioPhoto(item.id);
            leave();
            onDeleted();
            router.back();
            publishMyProfile(after);
          } catch (err) {
            setProblem(errorMessage(err));
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <FormToolbar cancel ready={changed} busy={busy} onSave={save} />
      <ErrorBanner message={problem} />
      <Pressable
        onPress={() => setViewing(0)}
        accessibilityRole="imagebutton"
        accessibilityLabel="See the photo full size">
        <Image
          source={{ uri: mediaUrl(item.imageUrl) }}
          style={[styles.photo, { backgroundColor: theme.surfaceMuted }]}
          contentFit="contain"
          transition={150}
        />
      </Pressable>
      <Card>
        <TextField
          label="Caption (optional)"
          value={caption}
          onChangeText={setCaption}
          maxLength={140}
          placeholder="e.g. Lived-in blonde"
          hint={countHint(caption, 140)}
          editable={!busy}
        />
      </Card>
      <Button
        title="Delete photo"
        icon="trash"
        variant="danger"
        disabled={busy}
        onPress={confirmDelete}
      />
      <ImageViewer items={[item]} index={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 340, borderRadius: Radius.lg },
});
