import { AU_STATES, type AuState, salonSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { SalonLogo } from '@/components/job-card';
import { PickerField } from '@/components/picker-field';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorBanner, ErrorView } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { ApiProblem, api, errorMessage } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { givenName } from '@/lib/format';
import { type FieldErrors, issuesOf } from '@/lib/form-errors';
import { type Listing, type SalonQuery, useSalonSetup } from '@/lib/salon-setup';

const STATE_OPTIONS = AU_STATES.map((s) => ({ value: s.value, label: s.value }));

/** The listing a 409's hint points to: "…claim it at /salons/vic/fitzroy/bella-rosa/claim". */
const claimPathIn = (hint: string | undefined) =>
  hint?.match(/(\/salons\/[a-z0-9/-]+)\/claim\b/)?.[1];

/**
 * Adding a salon that isn't listed (D-22): what job seekers see on its page and its jobs. Its ABN
 * is checked on the Australian Business Register; one that belongs to a listed salon offers that
 * listing's claim instead. Its website, socials and about are added later, under Salon details.
 */
export default function NewSalonScreen() {
  const router = useRouter();
  const { query } = useSalonSetup();
  if (!query) {
    return (
      <ErrorView
        message="Find your salon first: its name and postcode."
        onRetry={() => router.replace('/salon-setup/find')}
      />
    );
  }
  return <NewSalonForm query={query} />;
}

type Draft = {
  name: string;
  abn: string;
  contactName: string;
  phone: string;
  suburb: string;
  state: AuState | undefined;
};

function NewSalonForm({ query }: { query: SalonQuery }) {
  const router = useRouter();
  const user = useUser();
  const { progress, matches, setListing } = useSalonSetup();
  const [draft, setDraft] = useState<Draft>(() => ({
    name: query.name,
    abn: '',
    contactName: givenName(user.name),
    phone: user.contactPhone ?? '',
    suburb: '',
    state: undefined,
  }));
  const [places, setPlaces] = useState<{ suburb: string; state: AuState }[] | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listed, setListed] = useState<Listing | null>(null);

  const set = <K extends keyof Draft>(key: K) => (value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // The postcode's suburbs: one is filled in, several are picked from. Without them (offline, an
  // unknown postcode) the suburb is typed.
  useEffect(() => {
    let alive = true;
    api
      .suburbsIn(query.postcode)
      .then(({ suburbs }) => {
        if (!alive) return;
        setPlaces(suburbs);
        const only = suburbs.length === 1 ? suburbs[0] : undefined;
        if (only) setDraft((d) => ({ ...d, suburb: only.suburb, state: only.state }));
      })
      .catch(() => {
        if (alive) setPlaces([]);
      });
    return () => {
      alive = false;
    };
  }, [query.postcode]);

  async function add() {
    if (busy) return;
    setProblem(null);
    const parsed = salonSchema.safeParse({ ...draft, postcode: query.postcode });
    if (!parsed.success) {
      setErrors(issuesOf(parsed.error.issues));
      setProblem('Check the highlighted fields.');
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const salon = await api.salon.createSalon(parsed.data);
      router.replace({ pathname: '/salon-setup/pictures', params: { salonId: salon.id } });
    } catch (err) {
      // Its ABN belongs to a listed salon: claim that instead of adding it twice.
      const path = err instanceof ApiProblem && err.status === 409 ? claimPathIn(err.hint) : undefined;
      const page = path ? await api.salonPage(path).catch(() => null) : null;
      if (page) {
        setListed(page.salon);
      } else {
        if (err instanceof ApiProblem && err.errors.length) {
          setErrors(Object.fromEntries(err.errors.map((e) => [e.path.split('.')[0], e.message])));
        }
        setProblem(errorMessage(err));
      }
      setBusy(false);
    }
  }

  if (listed) {
    return (
      <SetupFrame
        progress={progress('confirm')}
        onBack={() => setListed(null)}
        title="That business is already listed"
        subtitle="That ABN belongs to a salon in our directory. Claim it instead of adding it again."
        footer={
          <>
            <Button
              title={`Claim ${listed.name}`}
              onPress={() => {
                setListing(listed);
                router.push('/salon-setup/claim');
              }}
            />
            <Button title="Check the ABN" variant="ghost" onPress={() => setListed(null)} />
          </>
        }>
        <Card style={styles.listing}>
          <SalonLogo uri={listed.logoUrl} name={listed.name} size={44} />
          <View style={styles.flex}>
            <Text variant="bodyStrong">{listed.name}</Text>
            <Text variant="small" color="textSecondary">
              {listed.suburb} {listed.state} {listed.postcode}
            </Text>
          </View>
        </Card>
      </SetupFrame>
    );
  }

  const several = places && places.length > 1 ? places : null;

  return (
    <SetupFrame
      progress={progress('confirm')}
      back
      title="Your salon’s details"
      subtitle={
        matches.length
          ? 'This is what job seekers see on its page and its jobs.'
          : `We couldn’t find ${query.name} in the directory, so let’s add it. This is what job seekers see.`
      }
      footer={<Button title="Add this salon" loading={busy} onPress={add} />}>
      <TextField
        label="Salon name"
        value={draft.name}
        onChangeText={set('name')}
        autoCapitalize="words"
        maxLength={120}
        error={errors.name}
      />
      <TextField
        label="ABN"
        value={draft.abn}
        onChangeText={set('abn')}
        keyboardType="number-pad"
        maxLength={14}
        hint="11 digits. We check it on the Australian Business Register."
        error={errors.abn}
      />
      <TextField
        label="Contact name"
        value={draft.contactName}
        onChangeText={set('contactName')}
        autoComplete="name"
        maxLength={120}
        hint="Who job seekers and Salon Staff can ask for."
        error={errors.contactName}
      />
      <TextField
        label="Salon phone"
        value={draft.phone}
        onChangeText={set('phone')}
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={20}
        error={errors.phone}
      />
      {several ? (
        <PickerField
          label="Suburb"
          value={draft.suburb || undefined}
          options={several.map((p) => ({ value: p.suburb, label: `${p.suburb} ${p.state}` }))}
          onChange={(suburb) => {
            const place = several.find((p) => p.suburb === suburb);
            setDraft((d) => ({ ...d, suburb, state: place?.state ?? d.state }));
          }}
          hint={`In ${query.postcode}.`}
          error={errors.suburb}
        />
      ) : (
        <View style={styles.pair}>
          <View style={styles.wide}>
            <TextField
              label="Suburb"
              value={draft.suburb}
              onChangeText={set('suburb')}
              autoCapitalize="words"
              maxLength={80}
              hint={`In ${query.postcode}.`}
              error={errors.suburb}
            />
          </View>
          <View style={styles.flex}>
            <PickerField
              label="State"
              value={draft.state}
              options={STATE_OPTIONS}
              onChange={set('state')}
              error={errors.state}
            />
          </View>
        </View>
      )}
      {errors.postcode ? <ErrorBanner message={`Postcode: ${errors.postcode}`} /> : null}
      <ErrorBanner message={problem} />
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wide: { flex: 2 },
  pair: { flexDirection: 'row', gap: Spacing.three },
  listing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
