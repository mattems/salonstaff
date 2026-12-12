import { BRAND } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { SalonLogo } from '@/components/job-card';
import { Pill } from '@/components/pill';
import { SetupFrame } from '@/components/setup-screen';
import { RowDivider } from '@/components/swipe-row';
import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';
import type { SalonMatch } from '@/lib/api';
import { useSalonSetup } from '@/lib/salon-setup';

/**
 * "Is this your salon?" (D-22): listed salons near the postcode with a name like theirs. "This is
 * mine" claims one in place; otherwise it's added as a new salon. One they own already just
 * closes the setup.
 */
export default function SalonMatchesScreen() {
  const router = useRouter();
  const { progress, query, matches, setListing, finish } = useSalonSetup();
  const name = query?.name ?? 'it';

  function claim(match: SalonMatch) {
    setListing(match);
    router.push('/salon-setup/claim');
  }

  return (
    <SetupFrame
      progress={progress('confirm')}
      back
      title={matches.length === 1 ? 'Is this your salon?' : 'Is one of these your salon?'}
      subtitle={query ? `Listed salons near ${query.postcode} with a name like “${query.name}”.` : undefined}
      footer={
        <>
          <Text variant="small" color="textSecondary">
            Not listed here?
          </Text>
          <Button
            title={`Add ${name} as a new salon`}
            icon="add"
            variant="outline"
            onPress={() => router.push('/salon-setup/details')}
          />
        </>
      }>
      <Card style={styles.list}>
        {matches.map((match, i) => (
          <Fragment key={match.id}>
            {i > 0 ? <RowDivider /> : null}
            <View style={styles.row}>
              <SalonLogo uri={match.logoUrl} name={match.name} size={44} />
              <View style={styles.text}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {match.name}
                </Text>
                <Text variant="small" color="textSecondary">
                  {match.suburb} {match.state} {match.postcode}
                  {match.distanceKm ? ` · ${match.distanceKm} km away` : ''}
                </Text>
                <Badges match={match} />
                {match.yourRole === 'owner' ? (
                  <Button
                    title="Done"
                    size="sm"
                    variant="outline"
                    style={styles.action}
                    onPress={() => void finish()}
                  />
                ) : (
                  <Button
                    title="This is mine"
                    size="sm"
                    style={styles.action}
                    onPress={() => claim(match)}
                  />
                )}
              </View>
            </View>
          </Fragment>
        ))}
      </Card>
    </SetupFrame>
  );
}

/** What's known about a match: yours already, managed by someone, a checked business. */
function Badges({ match }: { match: SalonMatch }) {
  const pills = [
    match.yourRole === 'owner' ? <Pill key="own" label="You own this" tone="success" /> : null,
    match.yourRole === 'manager' ? <Pill key="manage" label="You manage this" tone="info" /> : null,
    !match.yourRole && match.claimed ? (
      <Pill key="claimed" label={`Already managed on ${BRAND.name}`} tone="neutral" />
    ) : null,
    match.verified ? <Pill key="verified" label="Verified business" tone="neutral" /> : null,
  ].filter(Boolean);
  if (!pills.length) return null;
  return <View style={styles.badges}>{pills}</View>;
}

const styles = StyleSheet.create({
  list: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  text: { flex: 1, gap: Spacing.one },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  action: { alignSelf: 'flex-start', marginTop: Spacing.one },
});
