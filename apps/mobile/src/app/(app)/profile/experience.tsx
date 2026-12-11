import { PROFILE_LIMITS } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { Fragment } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { sortExperience } from '@/components/experience-timeline';
import { Icon } from '@/components/icon';
import { profileSection } from '@/components/needs-profile';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { RowDivider, SwipeRow } from '@/components/swipe-row';
import { StatusPill } from '@/components/verification-step';
import { Spacing } from '@/constants/theme';
import { useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type MyProfile } from '@/lib/api';
import { formatPeriod } from '@/lib/format';

export default profileSection(ExperienceScreen);

function ExperienceScreen() {
  const { data, error, loading, refreshing, reload, refresh, setData } = useMyProfile();
  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const update = (next: MyProfile) => setData(() => next);
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <StaleBanner message={error} onRetry={reload} />
      <ExperienceCard full={data} onChange={update} />
      <EducationCard full={data} onChange={update} />
    </Screen>
  );
}

/** Asks first, as every delete does; then removes it (the API answers with the whole profile). */
function confirmRemove(
  title: string,
  body: string,
  work: () => Promise<MyProfile>,
  onChange: (p: MyProfile) => void,
) {
  Alert.alert(title, body, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: async () => {
        try {
          onChange(await work());
        } catch (err) {
          Alert.alert('Couldn’t delete it', errorMessage(err));
        }
      },
    },
  ]);
}

/** The last row of a list: adds another. */
function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name="add" size={18} color={theme.brand} />
      <Text variant="bodyStrong" color="brand">
        {label}
      </Text>
    </Pressable>
  );
}

// ---------- Experience ----------

function ExperienceCard({ full, onChange }: { full: MyProfile; onChange: (p: MyProfile) => void }) {
  const router = useRouter();
  const canAdd = full.experience.length < PROFILE_LIMITS.experience;
  const items = sortExperience(full.experience);
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Experience
      </Text>
      <Card style={styles.list}>
        {items.map((item, i) => (
          <Fragment key={item.id}>
            {i > 0 ? <RowDivider /> : null}
            <SwipeRow
              menu
              label={`${item.title}, ${item.salonName}`}
              hint="Edits the role"
              onPress={() => router.push({ pathname: '/profile/add-role', params: { id: item.id } })}
              actions={[
                {
                  label: 'Delete',
                  tone: 'danger',
                  onPress: () =>
                    confirmRemove(
                      'Delete this role?',
                      `${item.title} at ${item.salonName} comes off your profile.`,
                      () => api.removeExperience(item.id),
                      onChange,
                    ),
                },
              ]}>
              <Text variant="bodyStrong">{item.title}</Text>
              <Text variant="small" color="textSecondary">
                {item.salonName}
                {item.location ? ` · ${item.location}` : ''}
              </Text>
              <Text variant="caption" color="textMuted">
                {formatPeriod(item.startMonth, item.endMonth)}
              </Text>
            </SwipeRow>
          </Fragment>
        ))}
        {canAdd ? (
          <>
            {items.length ? <RowDivider /> : null}
            <AddRow label="Add a role" onPress={() => router.push('/profile/add-role')} />
          </>
        ) : null}
      </Card>
      {items.length ? (
        <Text variant="caption" color="textMuted">
          {canAdd
            ? 'Tap a role to change it. To delete one, use the menu button on its row, or swipe left.'
            : `That’s the most roles a profile can have (${PROFILE_LIMITS.experience}). Delete one to add another.`}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- Qualifications ----------

function EducationCard({ full, onChange }: { full: MyProfile; onChange: (p: MyProfile) => void }) {
  const router = useRouter();
  const canAdd = full.education.length < PROFILE_LIMITS.education;
  // Back to Verification if that's where they came from, rather than a second copy on top of this.
  const sendCertificate = () => router.dismissTo('/verification');
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted">
        Qualifications
      </Text>
      <Card style={styles.list}>
        {full.education.map((item, i) => {
          const status = item.verification?.status;
          // Verified, or being checked: what was checked can't be changed (the API refuses it).
          const locked = status === 'verified' || status === 'pending';
          return (
            <Fragment key={item.id}>
              {i > 0 ? <RowDivider /> : null}
              <SwipeRow
                menu
                label={item.verification ? item.qualification : `${item.qualification}, not verified`}
                onPress={
                  locked
                    ? undefined
                    : () =>
                        router.push({ pathname: '/profile/add-qualification', params: { id: item.id } })
                }
                hint={locked ? undefined : 'Edits the qualification'}
                // Two at most beside tapping to edit: Android's menu has room for two.
                actions={[
                  ...(locked ? [] : [{ label: 'Send certificate', onPress: sendCertificate }]),
                  {
                    label: 'Delete',
                    tone: 'danger',
                    onPress: () =>
                      confirmRemove(
                        'Delete this qualification?',
                        `${item.qualification} comes off your profile.`,
                        () => api.removeEducation(item.id),
                        onChange,
                      ),
                  },
                ]}>
                <View style={styles.rowLine}>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{item.qualification}</Text>
                    {item.institution || item.year ? (
                      <Text variant="small" color="textSecondary">
                        {[item.institution, item.year].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  {item.verification ? (
                    <StatusPill status={item.verification.status} />
                  ) : (
                    // Its own button within the row (which edits): the same words as the button it
                    // leads to, on Verification. Screen readers have it as an action of the row.
                    <Pressable
                      onPress={sendCertificate}
                      hitSlop={10}
                      accessible={false}
                      importantForAccessibility="no"
                      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
                      <Text variant="smallStrong" color="brand">
                        Send certificate
                      </Text>
                    </Pressable>
                  )}
                </View>
              </SwipeRow>
            </Fragment>
          );
        })}
        {canAdd ? (
          <>
            {full.education.length ? <RowDivider /> : null}
            <AddRow
              label="Add a qualification"
              onPress={() => router.push('/profile/add-qualification')}
            />
          </>
        ) : null}
      </Card>
      {full.education.length ? (
        <Text variant="caption" color="textMuted">
          {canAdd
            ? 'Tap a qualification to change it, unless it’s verified or being checked. To send its certificate or delete it, use the menu button on its row, or swipe left.'
            : `That’s the most qualifications a profile can have (${PROFILE_LIMITS.education}). Delete one to add another.`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.two },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
