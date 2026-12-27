import { EMPLOYMENT_TYPES, formatYearsWanted, labelFor } from '@salonstaff/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { MenuGroup, MenuRow } from '@/components/menu';
import { Pill } from '@/components/pill';
import { ApplicantRow, JOB_STATUS } from '@/components/salon';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/state-views';
import { Stat, StatRow } from '@/components/stat-row';
import { RowDivider } from '@/components/swipe-row';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useRequest } from '@/hooks/use-request';
import { useSiteOpen } from '@/hooks/use-site-open';
import { ApiProblem, api, errorMessage, type PaymentRequest, type SalonJob } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { siteUrl } from '@/lib/config';
import { formatDate } from '@/lib/format';
import { useEnterSalon, useSalons } from '@/lib/salons';

/** Where a job is up to, in a few words. */
function statusLine(job: SalonJob): string {
  if (job.status === 'published') {
    return job.expiresAt ? `Live until ${formatDate(job.expiresAt)}` : 'Live';
  }
  if (job.status === 'draft') return 'Not published yet';
  if (job.status === 'expired') return 'Its listing ran out';
  return 'Closed: not taking applications';
}

/**
 * One of your jobs (D-20): its title in the serif, where it's up to, how many applied, and what to
 * do with it: edit it, share it, see the ad as job seekers do, hide the pay or the minimum (D-33,
 * D-35), publish, close or relist it. Then who applied. Someone who can't pay asks an owner to
 * (D-76); an owner sees the request and pays on the website, as the app takes no payments (D-55).
 */
export default function SalonJobScreen() {
  const { salonId, id } = useLocalSearchParams<{ salonId: string; id: string }>();
  const router = useRouter();
  const { jobRoles, id: myId } = useUser();
  const { allSalons } = useSalons();
  // Its business is the one you're in now (D-76), as when a notification opens it.
  useEnterSalon(salonId);
  const salon = allSalons.find((s) => s.id === salonId);
  const canPay = salon?.role === 'owner' || !!salon?.canPay;
  const siteOpen = useSiteOpen();
  const [busy, setBusy] = useState(false);
  /** The switch's value while it saves, so it moves at once. */
  const [hidingPay, setHidingPay] = useState<boolean | null>(null);
  const [hidingYears, setHidingYears] = useState<boolean | null>(null);
  const { data, error, loading, refreshing, reload, refresh } = useRequest(
    async () => {
      const [job, applicants] = await Promise.all([
        api.salon.job(salonId, id),
        api.salon.applicants({ salonId, jobId: id, sort: 'newest' }),
      ]);
      return { job, applicants };
    },
    { key: `${salonId}/${id}`, refetchOnFocus: true },
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const { job, applicants } = data;
  const status = JOB_STATUS[job.status];
  const live = job.status === 'published';
  // A draft has no ad yet; a closed or expired one is still there, marked closed.
  const hasAd = job.status !== 'draft' && !job.removedReason;

  async function act(kind: 'publish' | 'close') {
    setBusy(true);
    try {
      await (kind === 'publish' ? api.salon.publish(salonId, id) : api.salon.close(salonId, id));
      await reload();
    } catch (err) {
      const listing = err instanceof ApiProblem && err.code === 'listing_needed';
      if (listing && !canPay) {
        Alert.alert(
          'It needs a listing',
          'An owner pays for each job. Ask them to pay for this one?',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Ask an owner', onPress: () => void ask('single_listing') },
          ],
        );
      } else {
        Alert.alert(
          kind === 'publish' ? 'Couldn’t publish it' : 'Couldn’t close it',
          listing
            ? 'It needs a listing: pay and publish it on the website, where your business pays for jobs.'
            : errorMessage(err),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  /** Runs a change to a request to pay, then shows the job as it is now. */
  async function request(change: () => Promise<unknown>, failed: string) {
    setBusy(true);
    try {
      await change();
      await reload();
    } catch (err) {
      Alert.alert(failed, errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const ask = (kind: PaymentRequest['kind']) =>
    request(() => api.salon.askToPay(salonId, id, kind), 'Couldn’t ask');
  const withdraw = (item: PaymentRequest) =>
    request(() => api.salon.withdrawRequest(item.id), 'Couldn’t withdraw it');
  function decline(item: PaymentRequest) {
    Alert.alert('Decline this request?', `${item.requestedBy?.name ?? 'They'} will be told.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Decline',
        style: 'destructive',
        onPress: () =>
          void request(() => api.salon.declineRequest(item.id, null), 'Couldn’t decline it'),
      },
    ]);
  }

  async function hide(field: 'hidePay' | 'hideMinYearsExperience', value: boolean) {
    const setShown = field === 'hidePay' ? setHidingPay : setHidingYears;
    setShown(value);
    try {
      await api.salon.updateJob(salonId, id, { [field]: value });
      await reload();
    } catch (err) {
      Alert.alert('Couldn’t change it', errorMessage(err));
    } finally {
      setShown(null);
    }
  }

  function confirmClose() {
    Alert.alert('Close this job?', 'It stops taking applications. You can relist it later.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close job', style: 'destructive', onPress: () => void act('close') },
    ]);
  }

  const edit = () =>
    router.push({ pathname: '/hire/edit-job/[salonId]/[id]', params: { salonId, id } });
  const share = () => {
    const url = siteUrl(job.path);
    return Share.share({
      message: `${job.title} at ${job.salon.name}, ${job.suburb}. Apply on Salon Staff: ${url}`,
      url,
      title: job.title,
    });
  };
  const seeAd = () =>
    router.push({ pathname: '/jobs/[id]', params: { id: job.id, path: job.path } });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.top}>
        <View style={styles.statusLine}>
          <Pill label={status.label} tone={status.tone} />
          <Text variant="small" color="textSecondary" style={styles.flex}>
            {statusLine(job)}
          </Text>
        </View>
        <Text variant="name" accessibilityRole="header">
          {job.title}
        </Text>
        <Text color="textSecondary">
          {labelFor(jobRoles, job.role)} · {labelFor(EMPLOYMENT_TYPES, job.employmentType)}
        </Text>
        <Text variant="small" color="textSecondary">
          {job.salon.name} · {job.suburb} {job.state}
          {job.pay ? ` · ${job.pay}` : ''}
          {job.minYearsExperience ? ` · ${formatYearsWanted(job.minYearsExperience)}` : ''}
        </Text>
        {job.removedReason ? (
          <Text variant="small" color="danger">
            Salon Staff took this job down: {job.removedReason}
          </Text>
        ) : null}
      </View>

      {job.paymentRequests.map((item) => (
        <Card key={item.id} style={styles.request}>
          <Text variant="bodyStrong">
            {canPay
              ? `${item.requestedBy?.userId === myId ? 'You' : (item.requestedBy?.name ?? 'Someone')} asked for ${item.kind === 'featured' ? 'this job to be featured' : 'a listing to publish this job'}`
              : `Waiting for an owner to pay for ${item.kind === 'featured' ? 'featuring it' : 'its listing'}`}
          </Text>
          <Text variant="small" color="textSecondary">
            {canPay
              ? `Asked ${formatDate(item.createdAt)}. Pay for it on the Salon Staff website, where your business pays for jobs, or decline it here.`
              : `Asked ${formatDate(item.createdAt)}. We’ve told your business’s owners.`}
          </Text>
          {canPay ? (
            <Button
              title="Decline"
              variant="outline"
              loading={busy}
              onPress={() => decline(item)}
            />
          ) : item.requestedBy?.userId === myId ? (
            <Button
              title="Withdraw"
              variant="outline"
              loading={busy}
              onPress={() => void withdraw(item)}
            />
          ) : null}
        </Card>
      ))}

      {job.status === 'draft' ? null : (
        <StatRow>
          <Stat value={job.applicants} label={job.applicants === 1 ? 'Applicant' : 'Applicants'} />
          <Stat value={job.newApplicants} label="New" />
        </StatRow>
      )}

      <View style={styles.actions}>
        {live ? (
          <>
            <Button title="Edit" icon="edit" variant="outline" onPress={edit} style={styles.flex} />
            {/* Not while the website shows its holding page: the link would go nowhere. */}
            {siteOpen ? (
              <Button title="Share" icon="share" onPress={() => void share()} style={styles.flex} />
            ) : null}
          </>
        ) : (
          <>
            <Button title="Edit" icon="edit" variant="outline" onPress={edit} style={styles.flex} />
            <Button
              title={job.status === 'draft' ? 'Publish' : 'Relist'}
              loading={busy}
              disabled={!!job.removedReason}
              onPress={() => void act('publish')}
              style={styles.flex}
            />
          </>
        )}
      </View>

      {hasAd || job.pay || job.minYearsExperience ? (
      <MenuGroup label="On the ad">
        {hasAd ? (
          <MenuRow
            icon="eye"
            title="See the ad"
            subtitle="As job seekers see it"
            onPress={seeAd}
          />
        ) : null}
        {job.pay ? (
          <MenuRow
            title="Hide the pay on the ad"
            subtitle={(hidingPay ?? job.hidePay) ? `Only your team sees ${job.pay}` : null}
            right={
              <Switch
                value={hidingPay ?? job.hidePay}
                disabled={hidingPay !== null}
                onValueChange={(value) => void hide('hidePay', value)}
                accessibilityLabel="Hide the pay on the ad"
              />
            }
          />
        ) : null}
        {job.minYearsExperience ? (
          <MenuRow
            title="Hide the minimum on the ad"
            right={
              <Switch
                value={hidingYears ?? job.hideMinYearsExperience}
                disabled={hidingYears !== null}
                onValueChange={(value) => void hide('hideMinYearsExperience', value)}
                accessibilityLabel="Hide the minimum experience on the ad"
              />
            }
          />
        ) : null}
      </MenuGroup>
      ) : null}

      <View style={styles.section}>
        <Text variant="overline" color="textMuted" style={styles.label}>
          {applicants.total ? `Applicants (${applicants.total})` : 'Applicants'}
        </Text>
        {applicants.items.length === 0 ? (
          <Text variant="small" color="textSecondary">
            {live
              ? 'Nobody yet. We’ll let you know when someone applies.'
              : job.status === 'draft'
                ? 'Publish the job to start getting applicants.'
                : 'Nobody applied.'}
          </Text>
        ) : (
          <Card style={styles.list}>
            {applicants.items.map((applicant, i) => (
              <Fragment key={applicant.id}>
                {i > 0 ? <RowDivider /> : null}
                <ApplicantRow
                  applicant={applicant}
                  showSalon={false}
                  showJob={false}
                  onPress={() =>
                    router.push({
                      pathname: '/hire/application/[salonId]/[id]',
                      params: { salonId, id: applicant.id },
                    })
                  }
                />
              </Fragment>
            ))}
          </Card>
        )}
      </View>

      {live ? (
        <MenuGroup>
          <MenuRow
            title="Close job"
            subtitle="Stop taking applications"
            color="danger"
            chevron={false}
            disabled={busy}
            onPress={confirmClose}
          />
        </MenuGroup>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { gap: Spacing.one },
  statusLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.one,
  },
  actions: { flexDirection: 'row', gap: Spacing.three },
  request: { gap: Spacing.two },
  section: { gap: 0 },
  label: { paddingHorizontal: Spacing.one, paddingBottom: Spacing.two + 2 },
  // Rows run edge to edge; each row has its own padding.
  list: { padding: 0, gap: 0, overflow: 'hidden' },
});
