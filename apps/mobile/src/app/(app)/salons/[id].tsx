import * as WebBrowser from 'expo-web-browser';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useToolbarIcon } from '@/components/header-items';
import { Icon, type IconName } from '@/components/icon';
import { JobCard } from '@/components/job-card';
import { CoverScrollView, SalonCover } from '@/components/salon-cover';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

/**
 * A salon's Instagram or TikTok link, from whatever it typed: a handle ("@willowandash"), or its
 * whole address with or without the "https://".
 */
function socialUrl(value: string | null, site: string, prefix = ''): string | null {
  const text = value?.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;
  if (/^(www\.|m\.)?(instagram|tiktok)\.com\//i.test(text)) return `https://${text}`;
  const handle = text.replace(/^@/, '').replace(/\/+$/, '');
  return handle ? `https://www.${site}/${prefix}${encodeURIComponent(handle)}` : null;
}

/** A website as typed, with the "https://" a browser needs. */
const webUrl = (value: string) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);

/**
 * A salon's page (D-34): its cover, about, links and live jobs. Opened from a job ad whose salon
 * chose to link to it.
 */
export default function SalonScreen() {
  const { path } = useLocalSearchParams<{ id: string; path: string }>();
  const router = useRouter();
  const moreIcon = useToolbarIcon('more');
  const reportIcon = useToolbarIcon('report');
  const { data: page, error, loading, reload } = useRequest(() => api.salonPage(path), {
    key: path,
  });

  if (loading && !page) return <LoadingView />;
  if (error && !page) return <ErrorView message={error} onRetry={reload} />;
  if (!page) return null;
  const { salon, jobs } = page;
  const instagram = socialUrl(salon.instagram, 'instagram.com');
  const tiktok = socialUrl(salon.tiktok, 'tiktok.com', '@');
  const contact = salon.contact;

  return (
    <CoverScrollView cover={salon.heroUrl} statusBar contentContainerStyle={styles.scroll}>
      {/* The name is below, beside the logo: not in the header as well. */}
      <Stack.Screen options={{ title: '' }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon={moreIcon} accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            icon={reportIcon}
            onPress={() =>
              router.push({
                pathname: '/inbox/report',
                params: { about: 'salon', id: salon.id, name: salon.name },
              })
            }>
            Report this salon
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <SalonCover
        cover={salon.heroUrl}
        logo={salon.logoUrl}
        name={salon.name}
        verified={salon.verified}
        place={`${salon.suburb}, ${salon.state}`}
      />
      <View style={styles.content}>
        <StaleBanner message={error} onRetry={reload} />
        {salon.website || instagram || tiktok ? (
          <View style={styles.links}>
            {salon.website ? (
              <Button
                title="Website"
                icon="globe"
                size="sm"
                variant="outline"
                onPress={() => void WebBrowser.openBrowserAsync(webUrl(salon.website as string))}
              />
            ) : null}
            {instagram ? (
              <Button
                title="Instagram"
                size="sm"
                variant="outline"
                onPress={() => void Linking.openURL(instagram).catch(() => {})}
              />
            ) : null}
            {tiktok ? (
              <Button
                title="TikTok"
                size="sm"
                variant="outline"
                onPress={() => void Linking.openURL(tiktok).catch(() => {})}
              />
            ) : null}
          </View>
        ) : null}

        {salon.about ? (
          <View style={styles.section}>
            <Text variant="overline" color="textMuted">
              About
            </Text>
            <Text color="textSecondary">{salon.about}</Text>
          </View>
        ) : null}

        {/* What the salon chose to show on its page: where it is and how to reach it. */}
        {contact?.address || contact?.phone || contact?.email ? (
          <Card style={styles.contact}>
            {contact.address ? (
              <ContactRow icon="location" label="Address" value={contact.address} />
            ) : null}
            {contact.phone ? (
              <ContactRow
                icon="phone"
                label="Phone"
                value={contact.phone}
                url={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
              />
            ) : null}
            {contact.email ? (
              <ContactRow
                icon="mail"
                label="Email"
                value={contact.email}
                url={`mailto:${contact.email}`}
              />
            ) : null}
          </Card>
        ) : null}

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

function ContactRow({
  icon,
  label,
  value,
  url,
}: {
  icon: IconName;
  label: string;
  value: string;
  /** Opens the phone or mail app; without it, the row is only read. */
  url?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!url}
      onPress={url ? () => void Linking.openURL(url).catch(() => {}) : undefined}
      accessibilityRole={url ? 'link' : undefined}
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [styles.contactRow, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={18} color={theme.brand} />
      <View style={styles.flex}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text variant="smallStrong" color={url ? 'brand' : 'text'}>
          {value}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  contact: { gap: Spacing.four },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  scroll: { paddingBottom: Spacing.seven },
  content: { paddingHorizontal: Spacing.five, paddingVertical: Spacing.four, gap: Spacing.four },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  section: { gap: Spacing.two, marginTop: Spacing.two },
});
