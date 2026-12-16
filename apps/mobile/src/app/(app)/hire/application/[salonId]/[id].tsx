import { RIGHT_TO_WORK, type SalonApplicationStatus, labelFor } from '@salonstaff/shared';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { ApplicationStage } from '@/components/application-status';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { MenuGroup, MenuRow } from '@/components/menu';
import { ProfilePhoto } from '@/components/profile-photo';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { VerificationScore } from '@/components/verification-score';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { api, errorMessage } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { formatAuMobile, formatDate, timeAgo } from '@/lib/format';
import { useEnterSalon, useSalons } from '@/lib/salons';

/**
 * One application (D-17): who applied and for what, where it's up to with the next step as a
 * button (you choose whether they're told, D-51), and getting in touch: the conversation, or their
 * number when they share it. Opening a new one makes it viewed.
 */
export default function SalonApplicationScreen() {
  const { salonId, id } = useLocalSearchParams<{ salonId: string; id: string }>();
  const router = useRouter();
  const { refreshSalons } = useSalons();
  useEnterSalon(salonId);
  const user = useUser();
  const [looking, setLooking] = useState(false);
  const { data, error, loading, refreshing, reload, refresh, setData } = useRequest(
    async () => {
      const application = await api.salon.application(salonId, id);
      const candidate = application.candidate
        ? await api.salon.candidate(salonId, application.candidateId).catch(() => null)
        : null;
      return { application, contact: candidate?.contact ?? null };
    },
    { key: `${salonId}/${id}`, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const { application, contact } = data;
  const person = application.candidate;
  const name = person ? `${person.firstName} ${person.lastName}` : 'Deleted account';
  const v = application.verification;

  const setStatus = (status: SalonApplicationStatus) =>
    setData((prev) => (prev ? { ...prev, application: { ...prev.application, status } } : prev));

  async function showNumber() {
    setLooking(true);
    try {
      const { phone } = await api.salon.showNumber(salonId, application.candidateId);
      Alert.alert(formatAuMobile(phone), `${person?.firstName ?? 'They'} can see that you looked.`, [
        { text: 'Close', style: 'cancel' },
        { text: 'Text', onPress: () => void Linking.openURL(`sms:${phone}`) },
        { text: 'Call', onPress: () => void Linking.openURL(`tel:${phone}`) },
      ]);
      void refreshSalons();
    } catch (err) {
      Alert.alert('Couldn’t show their number', errorMessage(err));
    } finally {
      setLooking(false);
    }
  }

  const openConversation = () =>
    router.push({
      pathname: '/hire/conversation/[salonId]/[userId]',
      params: { salonId, userId: application.candidateId },
    });
  const openProfile = () =>
    router.push({
      pathname: '/hire/candidate/[salonId]/[userId]',
      params: { salonId, userId: application.candidateId },
    });
  const messages =
    application.unreadMessages > 0
      ? `Messages (${application.unreadMessages} new)`
      : application.lastMessageAt
        ? 'Messages'
        : `Message ${person?.firstName ?? ''}`.trim();

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: '' }} />
      <StaleBanner message={error} onRetry={reload} />

      <View style={styles.header}>
        <ProfilePhoto
          photoUrl={person?.photoUrl}
          firstName={person?.firstName}
          lastName={person?.lastName}
          size={64}
        />
        <View style={styles.names}>
          <Text variant="name" accessibilityRole="header">
            {name}
          </Text>
          {person?.headline ? <Text color="textSecondary">{person.headline}</Text> : null}
          {person ? (
            <Text variant="small" color="textSecondary">
              {person.suburb} {person.state} · {person.yearsExperience ?? 0} yrs ·{' '}
              {labelFor(RIGHT_TO_WORK, person.rightToWork)}
            </Text>
          ) : null}
        </View>
      </View>

      {person ? (
        <View style={styles.actions}>
          <Button title={messages} icon="chat" onPress={openConversation} />
          {contact?.phone ? (
            <Button
              title="Show number"
              icon="phone"
              variant="outline"
              loading={looking}
              onPress={showNumber}
            />
          ) : null}
        </View>
      ) : null}
      {person && contact?.phoneAfterCheck ? (
        <Text variant="small" color="textSecondary">
          {person.firstName}’s number shows once we’ve checked your salon, usually within a working
          day.
        </Text>
      ) : null}

      <View>
        <Text variant="overline" color="textMuted" style={styles.label}>
          Stage
        </Text>
        <Card>
          <ApplicationStage
            salonId={salonId}
            applicationId={id}
            status={application.status as SalonApplicationStatus}
            firstName={person?.firstName ?? 'them'}
            onChange={setStatus}
          />
        </Card>
      </View>

      <MenuGroup label="Applied for">
        <MenuRow
          icon="jobs"
          title={application.job.title}
          subtitle={`${application.salon.name} · ${formatDate(application.createdAt)} (${timeAgo(application.createdAt)})`}
          onPress={() =>
            router.push({
              pathname: '/hire/job/[salonId]/[id]',
              params: { salonId, id: application.job.id },
            })
          }
        />
        {person ? (
          <MenuRow
            icon="profile"
            title="Full profile"
            subtitle="Experience, skills, portfolio and endorsements"
            onPress={openProfile}
          />
        ) : null}
      </MenuGroup>

      {application.coverNote ? (
        <View>
          <Text variant="overline" color="textMuted" style={styles.label}>
            Cover note
          </Text>
          <Card>
            <Text selectable>{application.coverNote}</Text>
          </Card>
        </View>
      ) : null}

      <Card>
        <VerificationScore verification={v} idCheckOffered={user.features.idCheck} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
  names: { flex: 1, gap: 2 },
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
  actions: { gap: Spacing.two },
});
