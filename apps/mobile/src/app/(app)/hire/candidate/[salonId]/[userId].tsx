import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { useToolbarIcon } from '@/components/header-items';
import { ProfileView } from '@/components/profile-view';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/state-views';
import { useRequest } from '@/hooks/use-request';
import { api } from '@/lib/api';
import { useEnterSalon } from '@/lib/salons';

/**
 * A job seeker's full profile, as your salon sees it (D-13): someone who applied, or whose profile
 * is open to salons.
 */
export default function CandidateScreen() {
  const { salonId, userId } = useLocalSearchParams<{ salonId: string; userId: string }>();
  useEnterSalon(salonId);
  const router = useRouter();
  const moreIcon = useToolbarIcon('more');
  const reportIcon = useToolbarIcon('report');
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    () => api.salon.candidate(salonId, userId),
    { key: `${salonId}/${userId}`, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const p = data.profile;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: `${p.firstName} ${p.lastName}` }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon={moreIcon} accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            icon={reportIcon}
            onPress={() =>
              router.push({
                pathname: '/inbox/report',
                params: {
                  about: 'job_seeker',
                  id: userId,
                  salonId,
                  name: p.firstName,
                  blocked: data.contact.blocked ? '1' : '0',
                },
              })
            }>
            {data.contact.blocked ? `Report ${p.firstName}` : `Report or block ${p.firstName}`}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <ProfileView
        full={data}
        action={
          data.contact.message ? (
            <Button
              title="Message"
              icon="chat"
              size="sm"
              onPress={() =>
                router.push({
                  pathname: '/hire/conversation/[salonId]/[userId]',
                  params: { salonId, userId },
                })
              }
              style={styles.start}
            />
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
});
