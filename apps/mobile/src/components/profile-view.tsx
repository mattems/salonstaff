import {
  EMPLOYMENT_TYPES,
  JOB_ROLES,
  RIGHT_TO_WORK,
  WEEKDAYS,
  labelFor,
} from '@salonstaff/shared';
import { Fragment, type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ExperienceTimeline } from '@/components/experience-timeline';
import { Icon, type IconName } from '@/components/icon';
import { ImageViewer } from '@/components/image-viewer';
import { Pill } from '@/components/pill';
import { PortfolioGrid } from '@/components/portfolio-grid';
import { ProfilePhoto } from '@/components/profile-photo';
import { SectionHeader } from '@/components/section-header';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { FullProfile } from '@/lib/api';

const handleOf = (handle: string) => `@${handle.replace(/^@/, '')}`;

/**
 * A job seeker's whole profile, as salons see it: on a salon's candidate screen (with `action`, a
 * way to contact them), and the job seeker's own "View profile". Goes inside a `Screen`.
 */
export function ProfileView({ full, action }: { full: FullProfile; action?: ReactNode }) {
  const theme = useTheme();
  const [photo, setPhoto] = useState<number | null>(null);
  const { profile: p, verification: v } = full;

  // Every check that passed, shown the same way.
  const verified = [
    v.identity === 'verified' ? 'ID' : null,
    v.rightToWork === 'verified' ? 'Right to work' : null,
    v.qualification === 'verified' ? 'Qualification' : null,
  ].filter((x): x is string => !!x);

  const facts: { icon: IconName; text: string }[] = [
    { icon: 'location', text: `${p.suburb} ${p.state}` },
    {
      icon: 'time',
      text: `${p.yearsExperience} ${p.yearsExperience === 1 ? 'year' : 'years'} experience`,
    },
    { icon: 'rightToWork', text: labelFor(RIGHT_TO_WORK, p.rightToWork) },
    ...(p.instagram ? [{ icon: 'web' as const, text: `Instagram ${handleOf(p.instagram)}` }] : []),
    ...(p.tiktok ? [{ icon: 'web' as const, text: `TikTok ${handleOf(p.tiktok)}` }] : []),
  ];

  const work: { label: string; value: string }[] = [
    { label: 'Specialties', value: p.specialties.join(', ') },
    { label: 'Brands', value: p.brands.join(', ') },
    {
      label: 'Looking for',
      value: p.employmentTypes.map((t) => labelFor(EMPLOYMENT_TYPES, t)).join(', '),
    },
    {
      label: 'Days',
      value: WEEKDAYS.filter((d) => p.availableDays.includes(d.value))
        .map((d) => d.label)
        .join(', '),
    },
  ].filter((row) => row.value);

  return (
    <>
      <Card>
        <View style={styles.header}>
          <ProfilePhoto photoUrl={p.photoUrl} firstName={p.firstName} lastName={p.lastName} size={72} />
          <View style={styles.headerText}>
            <Text variant="heading">
              {p.firstName} {p.lastName}
            </Text>
            {p.headline ? <Text color="textSecondary">{p.headline}</Text> : null}
            {p.openToWork ? <Pill label="Open to work" tone="brand" /> : null}
          </View>
        </View>

        {verified.length ? (
          <View style={styles.verified}>
            {verified.map((what) => (
              <View key={what} style={styles.tick}>
                <Icon name="verified" size={15} color={theme.success} />
                <Text variant="smallStrong" color="success">
                  {what} verified
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <Divider />
        <View style={styles.facts}>
          {facts.map((fact) => (
            <View key={fact.text} style={styles.fact}>
              <Icon name={fact.icon} size={15} color={theme.textMuted} />
              <Text variant="small" color="textSecondary" selectable style={styles.flex}>
                {fact.text}
              </Text>
            </View>
          ))}
        </View>
        {action}
      </Card>

      {p.about ? (
        <Card>
          <SectionHeader title="About" />
          <Text selectable>{p.about}</Text>
        </Card>
      ) : null}

      <Card>
        <SectionHeader title="Work" />
        <View style={styles.pills}>
          {p.roles.map((role) => (
            <Pill key={role} label={labelFor(JOB_ROLES, role)} />
          ))}
        </View>
        {work.map((row) => (
          <Fragment key={row.label}>
            <Divider />
            <View style={styles.detail}>
              <Text variant="caption" color="textMuted">
                {row.label}
              </Text>
              <Text variant="small">{row.value}</Text>
            </View>
          </Fragment>
        ))}
      </Card>

      {full.portfolio.length ? (
        <Card>
          <SectionHeader title="Portfolio" />
          <PortfolioGrid items={full.portfolio} onPressItem={setPhoto} />
        </Card>
      ) : null}

      {full.experience.length ? (
        <Card>
          <SectionHeader title="Experience" />
          <ExperienceTimeline items={full.experience} />
        </Card>
      ) : null}

      {full.education.length ? (
        <Card>
          <SectionHeader title="Qualifications" />
          {full.education.map((e, i) => (
            <Fragment key={e.id}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.education}>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{e.qualification}</Text>
                  {e.institution || e.year ? (
                    <Text variant="small" color="textSecondary">
                      {[e.institution, e.year].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                {e.verification?.status === 'verified' ? (
                  <Icon name="verified" size={18} color={theme.success} />
                ) : null}
              </View>
            </Fragment>
          ))}
        </Card>
      ) : null}

      {full.endorsements.length ? (
        <Card>
          <SectionHeader title="Endorsements" />
          {full.endorsements.map((e, i) => (
            <Fragment key={e.id}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.endorsement}>
                <Text selectable>“{e.body}”</Text>
                <Text variant="small" color="textSecondary">
                  {e.refereeName}
                  {e.refereeTitle ? `, ${e.refereeTitle}` : ''}
                  {e.salonName ? ` · ${e.salonName}` : ''}
                </Text>
              </View>
            </Fragment>
          ))}
        </Card>
      ) : null}

      <ImageViewer items={full.portfolio} index={photo} onClose={() => setPhoto(null)} />
    </>
  );
}

function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.border }]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  headerText: { flex: 1, gap: Spacing.one },
  verified: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.one },
  tick: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  facts: { gap: Spacing.two },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  detail: { gap: 2 },
  // The full width of the card, through its padding.
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.four },
  education: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  endorsement: { gap: Spacing.one },
});
