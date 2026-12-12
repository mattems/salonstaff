import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { SalonLogo } from '@/components/job-card';
import { MenuGroup, MenuRow } from '@/components/menu';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Radius } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage } from '@/lib/api';
import { mediaUrl } from '@/lib/config';
import { pickImage } from '@/lib/pick-image';
import { useSalonSetup } from '@/lib/salon-setup';

type Picture = 'logo' | 'hero';

/**
 * The last step (D-22): the salon's logo and a cover photo, both optional. The logo shows on its
 * jobs; both show on its page. Either can be changed later from the salon's screen.
 */
export default function SalonPicturesScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const theme = useTheme();
  const { progress, finish } = useSalonSetup();
  const [busy, setBusy] = useState<Picture | 'done' | null>(null);
  const { data: salon, error, loading, reload, setData } = useRequest(
    () => api.salon.salon(salonId),
    { key: salonId },
  );

  if (loading && !salon) return <LoadingView />;
  if (!salon) return <ErrorView message={error ?? 'Couldn’t load your salon.'} onRetry={reload} />;
  const owner = salon.role === 'owner';
  const any = !!salon.logoUrl || !!salon.heroUrl;

  async function choose(kind: Picture) {
    try {
      const file = await pickImage({ square: kind === 'logo' });
      if (!file) return;
      setBusy(kind);
      const changed = await api.salon.uploadPicture(salonId, kind, file);
      setData((before) => (before ? { ...before, ...changed } : before));
    } catch (err) {
      Alert.alert('Couldn’t add it', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function done() {
    setBusy('done');
    try {
      await finish();
    } finally {
      setBusy(null);
    }
  }

  return (
    <SetupFrame
      progress={progress('pictures')}
      title={`${salon.name} is yours`}
      subtitle={
        owner
          ? 'Add its logo and a cover photo, so job seekers know it’s you. You can do it later too.'
          : 'You’re on its team now.'
      }
      footer={
        <Button
          title={any || !owner ? 'Done' : 'Skip for now'}
          variant={any || !owner ? 'primary' : 'outline'}
          loading={busy === 'done'}
          disabled={busy === 'logo' || busy === 'hero'}
          onPress={done}
        />
      }>
      {owner ? (
        <MenuGroup footer="The logo shows on your jobs; both show on your salon’s page.">
          <MenuRow
            icon="photos"
            title="Logo"
            subtitle={busy === 'logo' ? 'Saving…' : salon.logoUrl ? 'Change it' : 'Square works best'}
            disabled={busy !== null}
            onPress={() => void choose('logo')}
            right={
              salon.logoUrl ? <SalonLogo uri={salon.logoUrl} name={salon.name} size={40} /> : null
            }
          />
          <MenuRow
            icon="addPhoto"
            title="Cover photo"
            subtitle={busy === 'hero' ? 'Saving…' : salon.heroUrl ? 'Change it' : 'Your salon, inside or out'}
            disabled={busy !== null}
            onPress={() => void choose('hero')}
            right={
              salon.heroUrl ? (
                <Image
                  source={{ uri: mediaUrl(salon.heroUrl) }}
                  style={[styles.hero, { backgroundColor: theme.surfaceMuted }]}
                  contentFit="cover"
                  accessibilityIgnoresInvertColors
                />
              ) : null
            }
          />
        </MenuGroup>
      ) : null}
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  hero: { width: 64, height: 40, borderRadius: Radius.sm },
});
