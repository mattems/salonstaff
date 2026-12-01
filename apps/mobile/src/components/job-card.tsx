import { EMPLOYMENT_TYPES, labelFor } from '@salonstaff/shared';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { Text } from '@/components/text';
import { VerifiedTick } from '@/components/verified-tick';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { JobSummary } from '@/lib/api';
import { mediaUrl } from '@/lib/config';
import { timeAgo } from '@/lib/format';

/** The salon's logo; nothing at all when it has none (no letter stand-in). */
export function SalonLogo({ uri, size = 44 }: { uri: string | null; size?: number }) {
  const theme = useTheme();
  if (!uri) return null;
  return (
    <Image
      source={{ uri: mediaUrl(uri) }}
      style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: theme.surfaceMuted }}
      contentFit="cover"
    />
  );
}

export function JobCard({ job }: { job: JobSummary }) {
  const theme = useTheme();
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${job.title} at ${job.salon.name}`}
      onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: job.id, path: job.path } })}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={styles.header}>
        <SalonLogo uri={job.salon.logoUrl} />
        <View style={styles.headerText}>
          <Text variant="subheading" numberOfLines={2}>
            {job.title}
          </Text>
          <View style={styles.salonRow}>
            <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.shrink}>
              {job.salon.name}
            </Text>
            {job.salon.verified ? <VerifiedTick /> : null}
          </View>
        </View>
      </View>

      <View style={styles.metaRow}>
        <Meta icon="location" text={`${job.suburb}, ${job.state}`} />
        {job.pay ? <Meta icon="pay" text={job.pay} /> : null}
      </View>

      <View style={styles.footerRow}>
        <View style={styles.pills}>
          {job.closed ? <Pill label="Closed" /> : null}
          {job.featured ? <Pill label="Featured" tone="brand" /> : null}
          <Pill label={labelFor(EMPLOYMENT_TYPES, job.employmentType)} />
        </View>
        {!job.closed && job.publishedAt ? (
          <Text variant="caption" color="textMuted">
            {timeAgo(job.publishedAt)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Meta({ icon, text }: { icon: 'location' | 'pay'; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.meta}>
      <Icon name={icon} size={14} color={theme.textMuted} />
      <Text variant="small" color="textSecondary" numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  header: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  headerText: { flex: 1, gap: 2 },
  salonRow: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.one },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pills: { flexDirection: 'row', gap: Spacing.two, flexShrink: 1, flexWrap: 'wrap' },
});
