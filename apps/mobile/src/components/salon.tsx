/**
 * Pieces of a salon account's screens (D-20, D-61): statuses, the salon filter when you're on
 * several, and the rows of its lists (in a card, with a `RowDivider` between them, like the job seeker's lists).
 */
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  labelFor,
} from '@salonstaff/shared';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { Pill, type Tone } from '@/components/pill';
import { ProfilePhoto } from '@/components/profile-photo';
import { Text } from '@/components/text';
import { VerifiedTick } from '@/components/verified-tick';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SalonApplicant, SalonJob } from '@/lib/api';
import { formatDate, timeAgo } from '@/lib/format';

export const APPLICATION_TONES: Record<ApplicationStatus, Tone> = {
  submitted: 'brand',
  viewed: 'info',
  shortlisted: 'brand',
  interview: 'warning',
  hired: 'success',
  declined: 'neutral',
  // Salons aren't sent withdrawn applications (D-27); here for completeness.
  withdrawn: 'neutral',
};

/** "New" for a submitted application, as the website says. */
export const applicationLabel = (status: ApplicationStatus) =>
  status === 'submitted' ? 'New' : labelFor(APPLICATION_STATUSES, status);

export const JOB_STATUS: Record<SalonJob['status'], { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  published: { label: 'Live', tone: 'success' },
  expired: { label: 'Expired', tone: 'warning' },
  closed: { label: 'Closed', tone: 'neutral' },
};

/** All your salons, or one: shown only when you're on more than one. */
export function SalonChips({
  salons,
  value,
  onChange,
}: {
  salons: { id: string; name: string }[];
  value: string | undefined;
  onChange: (salonId: string | undefined) => void;
}) {
  if (salons.length < 2) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipBar}
      contentContainerStyle={styles.chips}>
      <Chip label="All salons" selected={!value} onPress={() => onChange(undefined)} />
      {salons.map((salon) => (
        <Chip
          key={salon.id}
          label={salon.name}
          selected={value === salon.id}
          onPress={() => onChange(salon.id)}
        />
      ))}
    </ScrollView>
  );
}

/** `showStatus` off leaves out the status pill, for a list that is all one status. */
export function JobRow({
  job,
  showSalon,
  showStatus = true,
  onPress,
}: {
  job: SalonJob;
  showSalon: boolean;
  showStatus?: boolean;
  onPress: () => void;
}) {
  const status = JOB_STATUS[job.status];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${job.title}, ${status.label}, ${job.applicants} applicants${job.newApplicants ? `, ${job.newApplicants} new` : ''}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {job.title}
          </Text>
          {showStatus ? (
            <Pill label={status.label} tone={status.tone} />
          ) : job.newApplicants > 0 ? (
            <Pill label={`${job.newApplicants} new`} tone="brand" />
          ) : null}
        </View>
        <Text variant="small" color="textSecondary" numberOfLines={1}>
          {showSalon ? `${job.salon.name} · ` : ''}
          {job.suburb}, {job.state}
        </Text>
        <Text variant="caption" color="textMuted">
          {job.applicants} {job.applicants === 1 ? 'applicant' : 'applicants'}
          {job.newApplicants > 0 && showStatus ? ` · ${job.newApplicants} new` : ''}
          {job.status === 'published' && job.expiresAt
            ? ` · live until ${formatDate(job.expiresAt)}`
            : ''}
        </Text>
      </View>
    </Pressable>
  );
}

export function ApplicantRow({
  applicant,
  showSalon,
  showJob = true,
  onPress,
}: {
  applicant: SalonApplicant;
  showSalon: boolean;
  /** Off on a job's own page, where every row is for that job. */
  showJob?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const person = applicant.candidate;
  const name = person ? `${person.firstName} ${person.lastName}` : 'Deleted account';
  const v = applicant.verification;
  const verified = v.identity === 'verified' && v.rightToWork === 'verified';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${applicationLabel(applicant.status)}${applicant.unreadMessages ? ', unread messages' : ''}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View
        style={[
          styles.dot,
          { backgroundColor: applicant.unreadMessages > 0 ? theme.brand : 'transparent' },
        ]}
      />
      <ProfilePhoto
        photoUrl={person?.photoUrl}
        firstName={person?.firstName}
        lastName={person?.lastName}
        size={40}
      />
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {name}
          </Text>
          {verified ? <VerifiedTick /> : null}
          <View style={styles.flex} />
          <Pill
            label={applicationLabel(applicant.status)}
            tone={APPLICATION_TONES[applicant.status]}
          />
        </View>
        {showJob || showSalon ? (
          <Text variant="small" color="textSecondary" numberOfLines={1}>
            {[showJob ? applicant.job.title : null, showSalon ? applicant.salon.name : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : person?.headline ? (
          <Text variant="small" color="textSecondary" numberOfLines={1}>
            {person.headline}
          </Text>
        ) : null}
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {person?.headline && (showJob || showSalon) ? `${person.headline} · ` : ''}
          {person ? `${person.yearsExperience ?? 0} yrs · ` : ''}
          Score {v.score}/100 · Applied {timeAgo(applicant.createdAt)}
          {applicant.unreadMessages > 0
            ? ` · ${applicant.unreadMessages} unread ${applicant.unreadMessages === 1 ? 'reply' : 'replies'}`
            : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  // The chips scroll to the screen's edges.
  chipBar: { marginHorizontal: -Spacing.five },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.five },
  // Rows run edge to edge in their card; each row has its own padding.
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
});
