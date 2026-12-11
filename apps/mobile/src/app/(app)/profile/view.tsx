import { Stack } from 'expo-router';

import { useToolbarIcon } from '@/components/header-items';
import { ProfileView } from '@/components/profile-view';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { useMyProfile } from '@/hooks/use-my-profile';
import { shareProfile, shareUrlOf } from '@/lib/share-profile';

/** Your whole profile, as salons see it, with a pencil on each section; shared from here when it's public. */
export default function ViewProfileScreen() {
  const { data, error, loading, refreshing, reload, refresh } = useMyProfile();
  const shareIcon = useToolbarIcon('share');

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const shareUrl = shareUrlOf(data);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {shareUrl ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={shareIcon}
            accessibilityLabel="Share your profile"
            onPress={() => shareProfile(data, shareUrl)}
          />
        </Stack.Toolbar>
      ) : null}
      <StaleBanner message={error} onRetry={reload} />
      <Text variant="small" color="textSecondary">
        This is what salons see. The pencils, and the sections with nothing in them yet, show only
        to you. Your postcode, email and minimum pay are never shown, and your mobile only if
        you’ve allowed it under How salons contact you.
      </Text>
      <ProfileView full={data} editable />
    </Screen>
  );
}
