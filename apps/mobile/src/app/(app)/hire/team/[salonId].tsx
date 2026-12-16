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
import { businessOf, useEnterSalon, useSalons } from '@/lib/salons';

const ROLE: Record<SalonRole, string> = { owner: 'Owner', manager: 'Manager' };

/**
 * The business's team (D-11, D-76), as on the website: who's on it, in what role, the salons each
 * reaches and who can pay; invites waiting; and people asking to be owners (D-62), whom an owner
 * approves or declines. Owners change roles, salons and Can pay, take people off and invite;
 * anyone can leave. Opened from one salon, whose name the salon choices use.
 */
export default function TeamScreen() {
  const { salonId } = useLocalSearchParams<{ salonId: string }>();
  const router = useRouter();
  const { allSalons, refreshSalons } = useSalons();
  useEnterSalon(salonId);
  const [busy, setBusy] = useState(false);
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    async () => {
      const businessId = await businessOf(salonId, allSalons);
      return { businessId, ...(await api.salon.team(businessId)) };
    },
    { key: `team:${salonId}`, refetchOnFocus: true },
  );
  const salon = allSalons.find((s) => s.id === salonId);
  // The business's salons, for the names of the ones each manager reaches (D-76).
  const salons = allSalons.filter((s) => s.business && s.business.id === salon?.business?.id);
  const owner = salon?.role === 'owner';
  const several = salons.length > 1;

  /** The salons someone reaches, in words. */
  function reach(ids: string[] | null): string {
    if (ids === null) return 'All salons';
    const names = ids.map((i) => salons.find((s) => s.id === i)?.name).filter(Boolean);
    return names.length === ids.length
      ? names.join(', ')
      : `${ids.length} salon${ids.length === 1 ? '' : 's'}`;
  }
  const about = (item: { role: SalonRole; salonIds: string[] | null; canPay: boolean }) =>
    [
      ROLE[item.role],
      several && item.role === 'manager' ? reach(item.salonIds) : null,
      item.role === 'manager' && item.canPay ? 'Can pay' : null,
    ]
      .filter(Boolean)
      .join(' · ');

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const { businessId } = data;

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
      leaving ? 'Leave this business?' : `Take ${member.name} off the team?`,
      leaving
        ? 'You won’t see its salons’ jobs, applicants or messages any more.'
        : 'They won’t see its salons’ jobs, applicants or messages any more.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: leaving ? 'Leave' : 'Remove',
          style: 'destructive',
          onPress: () =>
            void run(
              () => api.salon.removeMember(businessId, member.userId),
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

  /** What you can do to someone; nothing that would leave the business without an owner. */
  function actionsFor(member: TeamMember): SheetAction[] {
    const lastOwner = member.role === 'owner' && owners === 1;
    if (lastOwner) return [];
    const actions: SheetAction[] = [];
    const change = (body: Parameters<typeof api.salon.changeMember>[2]) => () =>
      void run(() => api.salon.changeMember(businessId, member.userId, body));
    if (owner) {
      const role = member.role === 'owner' ? 'manager' : 'owner';
      actions.push({
        label: role === 'owner' ? 'Make owner' : 'Make manager',
        onPress: change({ role }),
      });
    }
    if (owner && member.role === 'manager') {
      actions.push({
        label: member.canPay ? 'Stop them paying for jobs' : 'Let them pay for jobs',
        onPress: change({ canPay: !member.canPay }),
      });
      const here = salon?.name ?? 'this salon';
      const ids = member.salonIds;
      if (several && ids === null) {
        actions.push({ label: `Only ${here}`, onPress: change({ salonIds: [salonId] }) });
      }
      if (several && ids !== null) {
        actions.push({ label: 'All salons', onPress: change({ salonIds: null }) });
        if (!ids.includes(salonId)) {
          actions.push({ label: `Add ${here}`, onPress: change({ salonIds: [...ids, salonId] }) });
        } else if (ids.length > 1) {
          actions.push({
            label: `Take off ${here}`,
            onPress: change({ salonIds: ids.filter((i) => i !== salonId) }),
          });
        }
      }
    }
    if (owner || member.you) {
      actions.push({
        label: member.you ? 'Leave the business' : 'Take off the team',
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
        onPress: () => void run(() => api.salon.answerClaim(businessId, claim.id, 'approve')),
      },
      {
        label: 'Decline',
        destructive: true,
        onPress: () => void run(() => api.salon.answerClaim(businessId, claim.id, 'decline')),
      },
    ]);
  }

  function inviteActions(item: TeamInvite) {
    showActions(item.email, [
      {
        label: 'Withdraw the invite',
        destructive: true,
        onPress: () => void run(() => api.salon.cancelInvite(businessId, item.id)),
      },
    ]);
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text variant="small" color="textSecondary">
        Managers handle jobs and applicants at the salons they reach. Owners also run the salons,
        the team and billing.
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
                  subtitle={[claim.salon.name, claim.email, claim.phone].filter(Boolean).join(' · ')}
                  disabled={busy}
                  onPress={() => claimActions(claim)}
                />
              </Fragment>
            ))}
          </Card>
          <Text variant="caption" color="textMuted" style={styles.label}>
            Approve them only if they run the business with you: they’ll own every salon. If nobody
            answers in a week, Salon Staff decide.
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
                subtitle={`${about(member)} · ${member.email ?? 'Mobile only'}`}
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
                  subtitle={`${about(item)} · until ${formatDate(item.expiresAt)}`}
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
          Only owners invite people or change what they can do.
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
