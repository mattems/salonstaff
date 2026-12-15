import { EMPLOYMENT_TYPES, labelFor } from '@salonstaff/shared';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { Text } from '@/components/text';
import { VerifiedTick } from '@/components/verified-tick';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type JobSummary } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { mediaUrl } from '@/lib/config';
import { initials, timeAgo } from '@/lib/format';
import { noteJob, useJobMark } from '@/lib/job-marks';

/**
 * What a job pays, or for a chair to rent, what it costs: said as a cost, so the rent isn't read
 * as pay. Null when there's no figure.
 */
export function payLabel(job: Pick<JobSummary, 'pay' | 'employmentType'>): string | null {
  if (!job.pay) return null;
  return job.employmentType === 'chair_rental' ? `Rent ${job.pay}` : job.pay;
}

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
 * A job in a list, in the style guide's look (D-45): a white card with a soft shadow, the salon
 * small at the top, the job's title, then where and what it pays. `showSalon` off
 * leaves out the salon's logo and name, for a list that is all one salon's jobs (its page, "More
 * jobs at…"). It says when they've applied for the job or saved it; `saveButton` (the Saved list)
 * shows the bookmark as a button instead, to unsave it there (and save it again).
 */
export function JobCard({
  job,
  showSalon = true,
  saveButton = false,
}: {
  job: JobSummary;
  showSalon?: boolean;
  saveButton?: boolean;
}) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const router = useRouter();
  const { user } = useAuth();
  const { applied, saved } = useJobMark(job);
  // Salons pay to feature a job (D-32): it sits on the pale teal tile with a teal "Featured" label.
  const featured = job.featured && !job.closed;
  const place = `${job.suburb}, ${job.state}`;
  const pay = payLabel(job);
  const type = labelFor(EMPLOYMENT_TYPES, job.employmentType);
  const meta = [place, pay].filter(Boolean).join(' · ');
  const tagBackground = featured ? theme.surface : theme.surfaceMuted;
  // Everything on the card, for a screen reader: it reads the card as one button.
  const label = [
    `${featured ? 'Featured: ' : ''}${job.title} at ${job.salon.name}`,
    place,
    pay,
    type,
    job.closed ? 'closed' : null,
    applied ? 'you’ve applied' : null,
    saved ? 'saved' : null,
  ]
    .filter(Boolean)
    .join(', ');

  async function toggleSave() {
    if (!user) return;
    const next = !saved;
    noteJob(user.id, job.id, { saved: next });
    try {
      if (next) await api.saveJob(job.id);
      else await api.unsaveJob(job.id);
    } catch (err) {
      noteJob(user.id, job.id, { saved: !next });
      Alert.alert('Couldn’t update saved jobs', errorMessage(err));
    }
  }
  const saveLabel = saved ? 'Remove from saved' : 'Save';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      // The bookmark is inside the card's one button, so a screen reader gets it as an action.
      accessibilityActions={saveButton ? [{ name: 'save', label: saveLabel }] : undefined}
      onAccessibilityAction={
        saveButton
          ? (event) => {
              if (event.nativeEvent.actionName === 'save') void toggleSave();
            }
          : undefined
      }
      onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: job.id, path: job.path } })}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: featured ? theme.tileTeal : theme.surface,
          opacity: pressed ? 0.75 : 1,
        },
        // A soft shadow by day; at night a hairline, as shadows don't show on the dark background.
        dark ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : styles.shadow,
      ]}>
      {showSalon || featured || saveButton ? (
        <View style={styles.top}>
          {showSalon ? (
            <>
              <SalonLogo uri={job.salon.logoUrl} name={job.salon.name} size={32} />
              <View style={styles.salonRow}>
                <Text variant="small" color="textSecondary" numberOfLines={1} style={styles.shrink}>
                  {job.salon.name}
                </Text>
                {job.salon.verified ? <VerifiedTick /> : null}
              </View>
            </>
          ) : (
            <View style={styles.flex} />
          )}
          {featured ? (
            <View style={[styles.featured, { backgroundColor: theme.brandFill }]}>
              <Icon name="star" size={11} color={theme.onBrandFill} />
              <Text variant="caption" style={[styles.tagText, { color: theme.onBrandFill }]}>
                Featured
              </Text>
            </View>
          ) : null}
          {saveButton ? (
            <Pressable
              onPress={() => void toggleSave()}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={saveLabel}
              style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
              <Icon name={saved ? 'savedFill' : 'saved'} size={22} color={theme.text} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.middle}>
        <Text style={styles.title} numberOfLines={2}>
          {job.title}
        </Text>
        <Text variant="small" color="textSecondary" numberOfLines={1}>
          {meta}
        </Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.tags}>
          {job.closed ? <Tag label="Closed" background={tagBackground} /> : null}
          <Tag label={type} background={tagBackground} />
          {applied ? <Pill label="Applied" tone="success" icon="check" /> : null}
          {saved && !saveButton ? <Pill label="Saved" tone="neutral" icon="savedFill" /> : null}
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

function Tag({ label, background }: { label: string; background: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: background }]}>
      <Text variant="caption" color="textSecondary" style={styles.tagText}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  logoFallback: { alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.four + 2,
    paddingVertical: Spacing.four,
    gap: Spacing.three,
  },
  shadow: { boxShadow: '0 2px 12px rgba(28, 25, 23, 0.06)' },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  salonRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  featured: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  middle: { gap: Spacing.one },
  // The title in the app's sans, a little bigger than body: the serif read too grand for job ads.
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: -0.2 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  tags: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1, flexWrap: 'wrap' },
  tag: { paddingHorizontal: Spacing.two + 2, paddingVertical: 3, borderRadius: Radius.pill },
  tagText: { fontWeight: '600' },
});
