import { useRouter } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { JobCard } from '@/components/job-card';
import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

export default function SavedScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { data, error, loading, refreshing, reload, refresh } = useRequest(api.mySaved, {
    refetchOnFocus: true,
  });

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;

  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={(job) => job.id}
      renderItem={({ item }) => <JobCard job={item} />}
      contentContainerStyle={styles.list}
      contentInsetAdjustmentBehavior="automatic"
      ItemSeparatorComponent={Separator}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={theme.brand}
          colors={[theme.brand]}
        />
      }
      ListEmptyComponent={
        <EmptyView
          icon="saved"
          title="No saved jobs yet"
          body="Tap the bookmark on a job to keep it here."
          actionLabel="Find jobs"
          onAction={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
        />
      }
    />
  );
}

function Separator() {
  return <View style={{ height: Spacing.three }} />;
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.five, paddingTop: Spacing.four, paddingBottom: Spacing.seven, flexGrow: 1 },
});
