import * as WebBrowser from 'expo-web-browser';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { JobCard } from '@/components/job-card';
import { CoverScrollView, SalonCover } from '@/components/salon-cover';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { api } from '@/lib/api';

/**
 * A salon's page (D-34): its cover, about, links and live jobs. Opened from a job ad whose salon
 * chose to link to it.
 */
export default function SalonScreen() {
  const { path } = useLocalSearchParams<{ id: string; path: string }>();
  const { data: page, error, loading, reload } = useRequest(() => api.salonPage(path), {
    key: path,
  });

  if (loading && !page) return <LoadingView />;
  if (error && !page) return <ErrorView message={error} onRetry={reload} />;
  if (!page) return null;
  const { salon, jobs } = page;
  const instagram = salon.instagram?.replace(/^@/, '');
  const tiktok = salon.tiktok?.replace(/^@/, '');

  return (
    <CoverScrollView cover={salon.heroUrl} statusBar contentContainerStyle={styles.scroll}>
      {/* On a cover the name is below it, not in the header over the picture. */}
      <Stack.Screen options={{ title: salon.heroUrl ? '' : salon.name }} />
      <SalonCover
        cover={salon.heroUrl}
        logo={salon.logoUrl}
        name={salon.name}
        verified={salon.verified}
        place={`${salon.suburb}, ${salon.state}`}
      />
      <View style={styles.content}>
        {salon.website || instagram || tiktok ? (
          <View style={styles.links}>
            {salon.website ? (
              <Button
                title="Website"
                icon="globe"
                size="sm"
                variant="outline"
                onPress={() => WebBrowser.openBrowserAsync(salon.website as string)}
              />
            ) : null}
            {instagram ? (
              <Button
                title="Instagram"
                size="sm"
                variant="outline"
                onPress={() => void Linking.openURL(`https://www.instagram.com/${instagram}`)}
              />
            ) : null}
            {tiktok ? (
              <Button
                title="TikTok"
                size="sm"
                variant="outline"
                onPress={() => void Linking.openURL(`https://www.tiktok.com/@${tiktok}`)}
              />
            ) : null}
          </View>
        ) : null}

        {salon.about ? <Text color="textSecondary">{salon.about}</Text> : null}

        <View style={styles.section}>
          <Text variant="heading">{jobs.length ? `Jobs (${jobs.length})` : 'Jobs'}</Text>
          {jobs.length ? (
            jobs.map((job) => <JobCard key={job.id} job={job} showSalon={false} />)
          ) : (
            <Text variant="small" color="textSecondary">
              No jobs open right now.
            </Text>
          )}
        </View>
      </View>
    </CoverScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: Spacing.seven },
  content: { paddingHorizontal: Spacing.five, paddingVertical: Spacing.four, gap: Spacing.four },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  section: { gap: Spacing.two, marginTop: Spacing.two },
});
