import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, type ReactNode, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { ProfilePhoto } from '@/components/profile-photo';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/state-views';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useTheme } from '@/hooks/use-theme';
import { type SheetAction, showActions } from '@/lib/action-sheet';
import {
  api,
  errorMessage,
  type OwnerClaim,
  type SalonRole,
  type TeamInvite,
  type TeamMember,
} from '@/lib/api';
import { formatDate, splitName } from '@/lib/format';
import { useSalons } from '@/lib/salons';

const ROLE: Record<SalonRole, string> = { owner: 'Owner', manager: 'Manager' };

/**
 * A salon's team (D-11), as on the website: who's on it and in what role, invites waiting, and
 * people asking to be owners (D-62), whom an owner approves or declines. Owners change roles, take
 * people off and invite; anyone can leave.
 */
export default function TeamScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const router = useRouter();
  const { salons, refreshSalons } = useSalons();
  const [busy, setBusy] = useState(false);
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    () => api.salon.team(salonId),
    { key: salonId, refetchOnFocus: true },
  );
  const salon = salons.find((s) => s.id === salonId);
  const owner = salon?.role === 'owner';

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;

  const invite = () => router.push({ pathname: '/hire/invite/[salonId]', params: { salonId } });

  /** Runs a change, then shows the team as it is now; a refusal (the last owner) is said. */
  async function run(change: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    try {
      await change();
      if (after) after();
      else await reload();
    } catch (err) {
      Alert.alert('Couldn’t change it', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function remove(member: TeamMember) {
    const leaving = member.you;
    Alert.alert(
      leaving ? 'Leave this salon?' : `Take ${member.name} off the team?`,
      leaving
        ? 'You won’t see its jobs, applicants or messages any more.'
        : 'They won’t see its jobs, applicants or messages any more.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: leaving ? 'Leave' : 'Remove',
          style: 'destructive',
          onPress: () =>
            void run(
              () => api.salon.removeMember(salonId, member.userId),
              leaving
                ? () => {
                    void refreshSalons();
                    router.dismissTo('/hiring');
                  }
                : undefined,
            ),
        },
      ],
    );
  }

  const owners = data.members.filter((m) => m.role === 'owner').length;

  /** What you can do to someone; nothing that would leave the salon without an owner. */
  function actionsFor(member: TeamMember): SheetAction[] {
    const lastOwner = member.role === 'owner' && owners === 1;
    if (lastOwner) return [];
    const actions: SheetAction[] = [];
    if (owner) {
      const role = member.role === 'owner' ? 'manager' : 'owner';
      actions.push({
        label: role === 'owner' ? 'Make owner' : 'Make manager',
        onPress: () => void run(() => api.salon.setMemberRole(salonId, member.userId, role)),
      });
    }
    if (owner || member.you) {
      actions.push({
        label: member.you ? 'Leave the salon' : 'Take off the team',
        destructive: true,
        onPress: () => remove(member),
      });
    }
    return actions;
  }

  function claimActions(claim: OwnerClaim) {
    showActions(claim.name, [
      {
        label: `Approve: make ${claim.name} an owner`,
        onPress: () => void run(() => api.salon.answerClaim(salonId, claim.id, 'approve')),
      },
      {
        label: 'Decline',
        destructive: true,
        onPress: () => void run(() => api.salon.answerClaim(salonId, claim.id, 'decline')),
      },
    ]);
  }

  function inviteActions(item: TeamInvite) {
    showActions(item.email, [
      {
        label: 'Withdraw the invite',
        destructive: true,
        onPress: () => void run(() => api.salon.cancelInvite(salonId, item.id)),
      },
    ]);
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text variant="small" color="textSecondary">
        Managers handle jobs and applicants. Owners also run the salon’s details, billing and team.
      </Text>

      {data.claims?.length ? (
        <View>
          <Text variant="overline" color="textMuted" style={styles.label}>
            Asking to be owners
          </Text>
          <Card style={styles.list}>
            {data.claims.map((claim, i) => (
              <Fragment key={claim.id}>
                {i > 0 ? <RowDivider /> : null}
                <PersonRow
                  photo={<ProfilePhoto photoUrl={null} {...splitName(claim.name)} size={40} />}
                  title={claim.name}
                  subtitle={[claim.email, claim.phone].filter(Boolean).join(' · ')}
                  disabled={busy}
                  onPress={() => claimActions(claim)}
                />
              </Fragment>
            ))}
          </Card>
          <Text variant="caption" color="textMuted" style={styles.label}>
            Approve them only if they run the salon with you. If nobody answers in a week, Salon
            Staff decide.
          </Text>
        </View>
      ) : null}

      <View>
        <Text variant="overline" color="textMuted" style={styles.label}>
          {data.members.length === 1 ? 'One person' : `${data.members.length} people`}
        </Text>
        <Card style={styles.list}>
          {data.members.map((member, i) => (
            <Fragment key={member.userId}>
              {i > 0 ? <RowDivider /> : null}
              <PersonRow
                photo={
                  <ProfilePhoto
                    photoUrl={member.photoUrl}
                    {...splitName(member.name)}
                    size={40}
                  />
                }
                title={member.name || member.email || 'Someone'}
                you={member.you}
                subtitle={`${ROLE[member.role]} · ${member.email ?? 'Mobile only'}`}
                disabled={busy}
                onPress={
                  actionsFor(member).length
                    ? () => showActions(member.you ? 'You' : member.name, actionsFor(member))
                    : undefined
                }
              />
            </Fragment>
          ))}
        </Card>
      </View>

      {data.invites.length ? (
        <View>
          <Text variant="overline" color="textMuted" style={styles.label}>
            Invites waiting
          </Text>
          <Card style={styles.list}>
            {data.invites.map((item, i) => (
              <Fragment key={item.id}>
                {i > 0 ? <RowDivider /> : null}
                <PersonRow
                  photo={<InviteIcon />}
                  title={item.email}
                  subtitle={`${ROLE[item.role]} · until ${formatDate(item.expiresAt)}`}
                  disabled={busy}
                  onPress={owner ? () => inviteActions(item) : undefined}
                />
              </Fragment>
            ))}
          </Card>
        </View>
      ) : null}

      {owner && owners === 1 && data.members.length > 1 ? (
        <Text variant="caption" color="textMuted">
          You’re the only owner. To leave, make someone else an owner first.
        </Text>
      ) : null}

      {owner ? (
        <Button title="Invite someone" icon="personAdd" variant="outline" onPress={invite} />
      ) : (
        <Text variant="caption" color="textMuted">
          Only owners invite people or change roles.
        </Text>
      )}
    </Screen>
  );
}

function PersonRow({
  photo,
  title,
  subtitle,
  you,
  disabled,
  onPress,
}: {
  photo: ReactNode;
  title: string;
  subtitle: string;
  you?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const content = (
    <>
      {photo}
      <View style={styles.flex}>
        <View style={styles.titleLine}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {title}
          </Text>
          {you ? <Pill label="You" /> : null}
        </View>
        <Text variant="small" color="textSecondary" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {onPress ? <Icon name="more" size={18} color={theme.textMuted} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}${you ? ', you' : ''}, ${subtitle}`}
      accessibilityHint="Shows what you can change"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.surfaceMuted }]}>
      {content}
    </Pressable>
  );
}

function InviteIcon() {
  const theme = useTheme();
  return (
    <View style={[styles.inviteIcon, { backgroundColor: theme.surfaceMuted }]}>
      <Icon name="mail" size={18} color={theme.brand} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  shrink: { flexShrink: 1 },
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 64,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inviteIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
