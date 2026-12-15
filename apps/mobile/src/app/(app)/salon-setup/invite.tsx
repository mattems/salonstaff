import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { SetupFrame } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { api, errorMessage, type InvitePreview } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';

/** The token from an invite's link (`…/invite?token=…`), or the token on its own. */
function tokenIn(text: string): string | null {
  const trimmed = text.trim();
  const fromLink = trimmed.match(/[?&]token=([^&#\s]+)/)?.[1];
  if (fromLink) return decodeURIComponent(fromLink);
  return /^[\w-]{16,200}$/.test(trimmed) ? trimmed : null;
}

/**
 * Joining a business's team (D-11, D-76) from the invite an owner emailed: its link, pasted here,
 * says which business, salons and role. Accepting puts them on the team, so they skip finding and adding a salon.
 */
export default function SalonInviteScreen() {
  const router = useRouter();
  const user = useUser();
  const [link, setLink] = useState('');
  const [invite, setInvite] = useState<{ token: string; preview: InvitePreview } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function look(text = link) {
    if (busy) return;
    setProblem(null);
    const token = tokenIn(text);
    if (!token) {
      setProblem('Paste the whole link from your invite email.');
      return;
    }
    setBusy(true);
    try {
      setInvite({ token, preview: await api.salon.invitePreview(token) });
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function paste() {
    const text = await Clipboard.getStringAsync();
    setLink(text);
    if (tokenIn(text)) void look(text);
  }

  async function join() {
    if (!invite || busy) return;
    setProblem(null);
    setBusy(true);
    try {
      const salon = await api.salon.acceptInvite(invite.token);
      router.replace({ pathname: '/salon-setup/pictures', params: { salonId: salon.id } });
    } catch (err) {
      setProblem(errorMessage(err));
      setBusy(false);
    }
  }

  if (invite) {
    const { preview } = invite;
    const role = preview.role === 'owner' ? 'an owner' : 'a manager';
    const otherEmail =
      user.email && preview.email.toLowerCase() !== user.email.toLowerCase() ? preview.email : null;
    return (
      <SetupFrame
        onBack={() => setInvite(null)}
        title={`Join ${preview.business.name}`}
        subtitle={`${preview.invitedBy ?? 'Its owner'} invited you to help run it as ${role}${preview.role === 'manager' && preview.canPay ? ', and to pay for jobs' : ''}.`}
        footer={
          <Button title={`Join ${preview.business.name}`} loading={busy} onPress={join} />
        }>
        <Card>
          <Text variant="bodyStrong">{preview.business.name}</Text>
          <Text variant="small" color="textSecondary">
            {preview.salons.length === 1
              ? `${preview.salon.name} · ${preview.salon.suburb} ${preview.salon.state}`
              : preview.allSalons
                ? `All ${preview.salons.length} of its salons`
                : preview.salons.map((s) => s.name).join(', ')}{' '}
            · {preview.role === 'owner' ? 'Owner' : 'Manager'}
          </Text>
          <Text variant="caption" color="textMuted">
            Sent to {preview.email}. It works until {formatDate(preview.expiresAt)}.
          </Text>
        </Card>
        {otherEmail ? (
          <Text variant="small" color="textSecondary">
            It was sent to {otherEmail}, not the email you signed in with. You can still join with
            this account.
          </Text>
        ) : null}
        <ErrorBanner message={problem} />
      </SetupFrame>
    );
  }

  return (
    <SetupFrame
      back
      title="Open your invite"
      subtitle="Invited to help run a salon? Copy the link from the invite email and paste it here."
      footer={
        <>
          <Button title="Paste the link" icon="copy" variant="outline" onPress={paste} />
          <Button title="Continue" disabled={!link.trim()} loading={busy} onPress={() => look()} />
        </>
      }>
      <View style={styles.fields}>
        <TextField
          label="Invite link"
          value={link}
          onChangeText={(v) => {
            setLink(v);
            if (problem) setProblem(null);
          }}
          placeholder="https://salonstaff.com.au/invite?token=…"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={() => look()}
        />
      </View>
      <ErrorBanner message={problem} />
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  fields: { gap: Spacing.four },
});
