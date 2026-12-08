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
import { initials, timeAgo } from '@/lib/format';

/**
 * The salon's logo. Without one: nothing at all, or, given `name`, its initials in the same shape
 * (for lists, where every row needs one to line up).
 */
export function SalonLogo({
  uri,
  name,
  size = 44,
}: {
  uri: string | null;
  name?: string;
  size?: number;
}) {
  const theme = useTheme();
  const shape = { width: size, height: size, borderRadius: size / 4, backgroundColor: theme.surfaceMuted };
  if (uri) return <Image source={{ uri: mediaUrl(uri) }} style={shape} contentFit="cover" />;
  if (!name) return null;
  // "Bella Rosa Hair" → "BR".
  const [first, second] = name.replace(/&/g, ' ').split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
  return (
    <View style={[shape, styles.logoFallback]} accessibilityElementsHidden importantForAccessibility="no">
      <Text
        style={{
          color: theme.textSecondary,
          fontSize: size * 0.34,
          lineHeight: size * 0.42,
          fontWeight: '600',
        }}>
        {initials(first, second)}
      </Text>
    </View>
  );
}

/**
 * A job in a list. `showSalon` off leaves out the salon's logo and name, for a list that is all
 * one salon's jobs (its page, "More jobs at…").
 */
export function JobCard({ job, showSalon = true }: { job: JobSummary; showSalon?: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  // Salons pay to feature a job (D-32): it gets a brand border, a faint brand background and a
  // label above it all.
  const featured = job.featured && !job.closed;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${featured ? 'Featured: ' : ''}${job.title} at ${job.salon.name}`}
      onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: job.id, path: job.path } })}
      style={({ pressed }) => [
        styles.card,
        featured && styles.featuredCard,
        {
          backgroundColor: featured ? theme.brandTint : theme.surface,
          borderColor: featured ? theme.brandFill : theme.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      {featured ? (
        <View style={[styles.featuredLabel, { backgroundColor: theme.brandFill }]}>
          <Icon name="star" size={12} color={theme.onBrandFill} />
          <Text variant="caption" style={[styles.featuredText, { color: theme.onBrandFill }]}>
            Featured
          </Text>
        </View>
      ) : null}
      <View style={styles.header}>
        {showSalon ? <SalonLogo uri={job.salon.logoUrl} name={job.salon.name} /> : null}
        <View style={styles.headerText}>
          <Text variant="subheading" numberOfLines={2}>
            {job.title}
          </Text>
          {showSalon ? (
            <View style={styles.salonRow}>
              <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.shrink}>
                {job.salon.name}
              </Text>
              {job.salon.verified ? <VerifiedTick /> : null}
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.metaRow}>
        <Meta icon="location" text={`${job.suburb}, ${job.state}`} />
        {job.pay ? <Meta icon="pay" text={job.pay} /> : null}
      </View>

      <View style={styles.footerRow}>
        <View style={styles.pills}>
          {job.closed ? <Pill label="Closed" /> : null}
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
  logoFallback: { alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  featuredCard: { borderWidth: 2 },
  featuredLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  featuredText: { fontWeight: '700' },
  header: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  headerText: { flex: 1, gap: 2 },
  salonRow: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.one },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pills: { flexDirection: 'row', gap: Spacing.two, flexShrink: 1, flexWrap: 'wrap' },
});
