import {
  EMPLOYMENT_TYPES,
  RIGHT_TO_WORK,
  WEEKDAYS,
  labelFor,
} from '@salonstaff/shared';
import { type Href, useRouter } from 'expo-router';
import { Fragment, type ReactNode, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { EditButton, type EditTarget } from '@/components/edit-button';
import { ExperienceTimeline } from '@/components/experience-timeline';
import { Icon, type IconName } from '@/components/icon';
import { ImageViewer } from '@/components/image-viewer';
import { Pill } from '@/components/pill';
import { PortfolioGrid } from '@/components/portfolio-grid';
import { ProfilePhoto } from '@/components/profile-photo';
import { SectionHeader } from '@/components/section-header';
import { Text } from '@/components/text';
import { VerificationScore } from '@/components/verification-score';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { FullProfile } from '@/lib/api';
import { useUser } from '@/lib/auth';

const handleOf = (handle: string) => `@${handle.replace(/^@/, '')}`;

/** Where the job seeker edits each section of their own profile. */
const EDIT = {
  basics: '/edit-profile',
  about: '/edit-profile',
  // Work comes from three screens.
  work: [
    { label: 'Roles', href: '/edit-profile' },
    { label: 'Specialties and brands', href: '/profile/skills' },
    { label: 'Job types and days', href: '/profile/availability' },
  ],
  portfolio: '/profile/portfolio',
  experience: '/profile/experience',
  qualifications: '/profile/experience',
  endorsements: '/profile/endorsements',
} as const satisfies Record<string, EditTarget>;

/** On your own profile, a section with nothing in it yet: what goes there, and where to add it. */
const EMPTY = {
  about: { hint: 'A few words about you and your work.', href: '/edit-profile' },
  portfolio: { hint: 'Photos of your work.', href: '/profile/portfolio' },
  experience: { hint: 'Where you’ve worked.', href: '/profile/add-role' },
  qualifications: { hint: 'Your certificates and training.', href: '/profile/add-qualification' },
  endorsements: {
    hint: 'A few words from someone you’ve worked with.',
    href: '/profile/ask-endorsement',
  },
} as const satisfies Record<string, { hint: string; href: Href }>;

/**
 * A job seeker's whole profile, as salons see it: on a salon's candidate screen (with `action`, a
 * way to contact them), and the job seeker's own "View profile" (`editable`: a pencil on each
 * section, to where it's edited, and the empty sections salons don't see, with Add). Goes inside a
 * `Screen`.
 */
export function ProfileView({
  full,
  action,
  editable,
}: {
  full: FullProfile;
  action?: ReactNode;
  editable?: boolean;
}) {
  const edit = (target: EditTarget) => (editable ? target : undefined);
  const theme = useTheme();
  const { features, jobRoles } = useUser();
  const idCheckOffered = features.idCheck;
  const [photo, setPhoto] = useState<number | null>(null);
  const { profile: p, verification: v } = full;

  const facts: { icon: IconName; text: string }[] = [
    { icon: 'location', text: `${p.suburb} ${p.state}` },
    {
      icon: 'time',
      // "Under a year", as where it's set says, not "0 years".
      text:
        p.yearsExperience === 0
          ? 'Under a year of experience'
          : `${p.yearsExperience} ${p.yearsExperience === 1 ? 'year' : 'years'} experience`,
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
          <ProfilePhoto photoUrl={p.photoUrl} firstName={p.firstName} lastName={p.lastName} size={96} />
          <View style={styles.headerText}>
            <Text variant="name" style={styles.center}>
              {p.firstName} {p.lastName}
            </Text>
            {p.headline ? (
              <Text color="textSecondary" style={styles.center}>
                {p.headline}
              </Text>
            ) : null}
            {/* Its own row: a pill keeps to the start of whatever holds it. */}
            {p.openToWork ? (
              <View style={styles.pillRow}>
                <Pill label="Open to work" tone="brand" />
              </View>
            ) : null}
          </View>
          {editable ? (
            <View style={styles.corner}>
              <EditButton label="basics" to={EDIT.basics} />
            </View>
          ) : null}
        </View>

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

      {/* What's been checked and what it's worth (D-52): what salons go by. */}
      <Card>
        <VerificationScore verification={v} idCheckOffered={idCheckOffered} />
      </Card>

      {p.about ? (
        <Card>
          <SectionHeader title="About" edit={edit(EDIT.about)} />
          <Text selectable>{p.about}</Text>
        </Card>
      ) : editable ? (
        <EmptySection title="About" {...EMPTY.about} />
      ) : null}

      <Card>
        <SectionHeader title="Work" edit={edit(EDIT.work)} />
        <View style={styles.pills}>
          {p.roles.map((role) => (
            <Pill key={role} label={labelFor(jobRoles, role)} />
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
          <SectionHeader title="Portfolio" edit={edit(EDIT.portfolio)} />
          <PortfolioGrid items={full.portfolio} onPressItem={setPhoto} />
        </Card>
      ) : editable ? (
        <EmptySection title="Portfolio" {...EMPTY.portfolio} />
      ) : null}

      {full.experience.length ? (
        <Card>
          <SectionHeader title="Experience" edit={edit(EDIT.experience)} />
          <ExperienceTimeline items={full.experience} />
        </Card>
      ) : editable ? (
        <EmptySection title="Experience" {...EMPTY.experience} />
      ) : null}

      {full.education.length ? (
        <Card>
          <SectionHeader title="Qualifications" edit={edit(EDIT.qualifications)} />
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
      ) : editable ? (
        <EmptySection title="Qualifications" {...EMPTY.qualifications} />
      ) : null}

      {full.endorsements.length ? (
        <Card>
          <SectionHeader title="Endorsements" edit={edit(EDIT.endorsements)} />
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
                {e.contact ? <RefereeContact contact={e.contact} /> : null}
              </View>
            </Fragment>
          ))}
        </Card>
      ) : editable ? (
        <EmptySection title="Endorsements" {...EMPTY.endorsements} />
      ) : null}

      <ImageViewer items={full.portfolio} index={photo} onClose={() => setPhoto(null)} />
    </>
  );
}

function EmptySection({ title, hint, href }: { title: string; hint: string; href: Href }) {
  const router = useRouter();
  return (
    <Card>
      <SectionHeader title={title} actionLabel="Add" onAction={() => router.push(href)} />
      <Text variant="small" color="textMuted">
        {hint}
      </Text>
    </Card>
  );
}

/**
 * How to reach a referee who agreed to be contacted, as the website shows it. The API sends it
 * only to a salon the job seeker applied to (D-13), so their own profile never has it.
 */
function RefereeContact({ contact }: { contact: { email: string; phone: string | null } }) {
  const open = (url: string) => () => void Linking.openURL(url).catch(() => {});
  return (
    <Text variant="small" color="textSecondary">
      Happy to be contacted:{' '}
      <Text
        variant="small"
        color="brand"
        accessibilityRole="link"
        onPress={open(`mailto:${contact.email}`)}
      >
        {contact.email}
      </Text>
      {contact.phone ? (
        <>
          {' · '}
          <Text
            variant="small"
            color="brand"
            accessibilityRole="link"
            onPress={open(`tel:${contact.phone.replace(/[^\d+]/g, '')}`)}
          >
            {contact.phone}
          </Text>
        </>
      ) : null}
    </Text>
  );
}

function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.border }]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Photo, name and headline centred one above the other.
  header: { alignItems: 'center', gap: Spacing.three },
  headerText: { alignSelf: 'stretch', alignItems: 'center', gap: Spacing.one },
  center: { textAlign: 'center' },
  pillRow: { flexDirection: 'row', marginTop: Spacing.one },
  // The pencil sits in the card's top corner, beside the photo.
  corner: { position: 'absolute', top: 0, right: 0 },
  facts: { gap: Spacing.two },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  detail: { gap: 2 },
  // The full width of the card, through its padding.
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.four },
  education: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  endorsement: { gap: Spacing.one },
});
