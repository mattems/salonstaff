import { postcodeSchema } from '@salonstaff/shared';
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { LinkLine } from '@/components/auth-links';
import { Button } from '@/components/button';
import { PickerField } from '@/components/picker-field';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { api, errorMessage } from '@/lib/api';
import { useSalonSetup } from '@/lib/salon-setup';

/**
 * "What's your salon called?" (D-22): its name and postcode. Most salons are already in the
 * directory (D-09), so listed ones with a name like it nearby are offered to claim; with none, it's
 * added as a new salon. Someone invited to a salon's team opens their invite instead.
 */
export default function FindSalonScreen() {
  const router = useRouter();
  const { progress, first, query, found, businessId, setBusinessId, owned } =
    useSalonSetup();
  const step = progress('find');
  const [name, setName] = useState(query?.name ?? '');
  const [postcode, setPostcode] = useState(query?.postcode ?? '');
  const [errors, setErrors] = useState<{ name?: string; postcode?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const postcodeRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function find() {
    if (busy) return;
    setProblem(null);
    const trimmed = name.trim();
    const code = postcodeSchema.safeParse(postcode);
    const next = {
      name: trimmed.length < 2 ? 'Enter your salon’s name' : undefined,
      postcode: code.success ? undefined : (code.error.issues[0]?.message ?? 'Enter a 4-digit postcode'),
    };
    if (next.name || next.postcode || !code.success) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const search = { name: trimmed, postcode: code.data };
      const { items } = await api.salon.matches(search.name, search.postcode);
      found(search, items);
      router.push(items.length ? '/salon-setup/matches' : '/salon-setup/details');
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SetupFrame
      progress={step}
      title="What’s your salon called?"
      subtitle="Most salons are already listed. We’ll find yours."
      // Another salon can be left with Back; the first is put off with Skip for now.
      back={step.index > 0 || !first}
      exit={first}
      footer={
        <>
          <Button title="Find my salon" icon="search" loading={busy} onPress={find} />
          {first ? (
            <Button
              title="Skip for now"
              variant="ghost"
              disabled={busy}
              onPress={() => router.dismissTo('/hiring')}
            />
          ) : null}
        </>
      }>
      <View style={styles.fields}>
        <TextField
          label="Salon name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (errors.name) setErrors((e) => ({ ...e, name: undefined }));
          }}
          placeholder="Bella Rosa Hair"
          autoFocus
          autoCapitalize="words"
          returnKeyType="next"
          maxLength={120}
          onSubmitEditing={() => postcodeRef.current?.focus()}
          error={errors.name}
        />
        <TextField
          ref={postcodeRef}
          label="Postcode"
          value={postcode}
          onChangeText={(v) => {
            setPostcode(v.replace(/\D/g, '').slice(0, 4));
            if (errors.postcode) setErrors((e) => ({ ...e, postcode: undefined }));
          }}
          placeholder="3065"
          keyboardType="number-pad"
          returnKeyType="search"
          maxLength={4}
          onSubmitEditing={find}
          error={errors.postcode}
        />
        {owned.length ? (
          // Which business it joins (D-76): one of yours, or a new one.
          <PickerField
            label="Add it to"
            value={businessId}
            options={[
              ...owned.map((b) => ({ value: b.id, label: b.name })),
              { value: 'new', label: 'A new business' },
            ]}
            onChange={setBusinessId}
            hint={
              businessId === 'new'
                ? 'With its own team and billing. You’ll be its owner.'
                : 'It shares that business’s team and billing.'
            }
          />
        ) : null}
      </View>
      <ErrorBanner message={problem} />
      <LinkLine
        lead="Got an invite?"
        link="Open the link in your email"
        onPress={() => router.push('/salon-setup/invite')}
      />
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  fields: { gap: Spacing.four },
});
