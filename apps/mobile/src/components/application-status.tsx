import {
  NOTIFIED_APPLICATION_STATUSES,
  SALON_APPLICATION_STATUSES,
  type SalonApplicationStatus,
} from '@salonstaff/shared';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Pill } from '@/components/pill';
import { APPLICATION_TONES, applicationLabel } from '@/components/salon';
import { SelectSheet } from '@/components/select-sheet';
import { Switch } from '@/components/switch';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage } from '@/lib/api';

const STATUS_OPTIONS = SALON_APPLICATION_STATUSES.map((s) => ({
  value: s.value,
  label: s.value === 'submitted' ? 'New' : s.label,
}));

/** How a move goes (D-51): tell them or not, a message with it, and closing the conversation. */
export type MoveChoice = { tell: boolean; message: string; close: boolean };

/**
 * Asks before moving an application (D-51): from where to where, whether to tell them (on by
 * default for shortlisted, interview, hired and not progressing), a message to send with it while
 * telling them, and whether to close the conversation so they can't write back.
 */
export function MoveSheet({
  move,
  firstName,
  onConfirm,
  onClose,
}: {
  move: { from: SalonApplicationStatus; to: SalonApplicationStatus } | null;
  firstName: string;
  onConfirm: (choice: MoveChoice) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={move !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      {move ? (
        <MoveForm
          key={`${move.from}:${move.to}`}
          move={move}
          firstName={firstName}
          onConfirm={onConfirm}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function MoveForm({
  move,
  firstName,
  onConfirm,
  onClose,
}: {
  move: { from: SalonApplicationStatus; to: SalonApplicationStatus };
  firstName: string;
  onConfirm: (choice: MoveChoice) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [tell, setTell] = useState(NOTIFIED_APPLICATION_STATUSES.includes(move.to));
  const [message, setMessage] = useState('');
  const [close, setClose] = useState(false);
  const declining = move.to === 'declined';
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
        <Text variant="heading">
          Move {firstName} from {applicationLabel(move.from)} to {applicationLabel(move.to)}?
        </Text>
        <View style={styles.option}>
          <Text style={styles.flex}>Tell {firstName}</Text>
          <Switch value={tell} onValueChange={setTell} accessibilityLabel={`Tell ${firstName}`} />
        </View>
        {tell ? (
          <TextField
            label="Message (optional)"
            placeholder={`Write to ${firstName}…`}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={2000}
          />
        ) : null}
        <View style={styles.option}>
          <View style={styles.flex}>
            <Text>Close the conversation</Text>
            {close ? (
              <Text variant="small" color="textSecondary">
                {firstName} can’t write back until you reopen it.
              </Text>
            ) : null}
          </View>
          <Switch
            value={close}
            onValueChange={setClose}
            accessibilityLabel="Close the conversation"
          />
        </View>
        <Button
          title={declining ? 'Not progressing' : `Move to ${applicationLabel(move.to)}`}
          variant={declining ? 'danger' : 'primary'}
          onPress={() => onConfirm({ tell, message: tell ? message.trim() : '', close })}
        />
        <Button title="Cancel" variant="ghost" onPress={onClose} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** What `useMove` takes: the application, and what to tell its screen. */
type MoveProps = {
  salonId: string;
  applicationId: string;
  status: SalonApplicationStatus;
  firstName: string;
  onChange: (status: SalonApplicationStatus) => void;
  /** After the move is saved: the conversation may have new notes in it. */
  onMoved?: () => void;
};

/**
 * Moving an application (D-51): `pick` opens the list of statuses, `moveTo` goes straight to
 * asking about one. Changes show at once and go back if it fails. Render `sheets` once.
 */
function useMove({ salonId, applicationId, status, firstName, onChange, onMoved }: MoveProps) {
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [next, setNext] = useState<SalonApplicationStatus | null>(null);

  function choose(picked: SalonApplicationStatus | undefined) {
    setChoosing(false);
    if (picked && picked !== status) setNext(picked);
  }

  async function confirm(choice: MoveChoice) {
    if (!next) return;
    setNext(null);
    const before = status;
    onChange(next);
    setSaving(true);
    try {
      await api.salon.setStatus(salonId, applicationId, next, choice);
      onMoved?.();
    } catch (err) {
      onChange(before);
      Alert.alert('Couldn’t change the status', errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const sheets = (
    <>
      <SelectSheet
        visible={choosing}
        title="Status"
        options={STATUS_OPTIONS}
        value={status}
        onSelect={choose}
        onClose={() => setChoosing(false)}
      />
      <MoveSheet
        move={next ? { from: status, to: next } : null}
        firstName={firstName}
        onConfirm={(choice) => void confirm(choice)}
        onClose={() => setNext(null)}
      />
    </>
  );
  return { saving, pick: () => setChoosing(true), moveTo: setNext, sheets };
}

/**
 * An application's status as a pill that changes it: pick one, then confirm the move in a sheet
 * (D-51).
 */
export function ApplicationStatusPicker(props: MoveProps) {
  const theme = useTheme();
  const { saving, pick, sheets } = useMove(props);
  const { status } = props;
  return (
    <>
      <Pressable
        onPress={pick}
        disabled={saving}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Status: ${applicationLabel(status)}. Change it`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
        <Pill label={applicationLabel(status)} tone={APPLICATION_TONES[status]} />
        {saving ? (
          <ActivityIndicator size="small" color={theme.textMuted} />
        ) : (
          <Icon name="chevronDown" size={12} color={theme.textMuted} />
        )}
      </Pressable>
      {sheets}
    </>
  );
}

/** The usual next stage from each one; hired and not progressing have none. */
const NEXT: Partial<Record<SalonApplicationStatus, SalonApplicationStatus>> = {
  submitted: 'shortlisted',
  viewed: 'shortlisted',
  shortlisted: 'interview',
  interview: 'hired',
};

const NEXT_TITLE: Partial<Record<SalonApplicationStatus, string>> = {
  shortlisted: 'Shortlist',
  interview: 'Interview',
  hired: 'Hire',
};

/**
 * Where an application is up to, with the next step as buttons (Shortlist, Interview, Hire, and
 * Not progressing), so moving someone along is one tap and a confirm (D-51). Any other stage is
 * under Change.
 */
export function ApplicationStage(props: MoveProps) {
  const theme = useTheme();
  const { saving, pick, moveTo, sheets } = useMove(props);
  const { status } = props;
  const next = NEXT[status];
  return (
    <View style={styles.stage}>
      <View style={styles.stageLine}>
        <Pill label={applicationLabel(status)} tone={APPLICATION_TONES[status]} />
        <View style={styles.flex} />
        {saving ? <ActivityIndicator size="small" color={theme.textMuted} /> : null}
        <Pressable
          onPress={pick}
          disabled={saving}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Stage: ${applicationLabel(status)}. Change it`}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="smallStrong" color="brand">
            Change
          </Text>
          <Icon name="chevronDown" size={12} color={theme.brand} />
        </Pressable>
      </View>
      {next ? (
        <View style={styles.steps}>
          <Button
            title={NEXT_TITLE[next] ?? applicationLabel(next)}
            size="sm"
            disabled={saving}
            onPress={() => moveTo(next)}
            style={styles.flex}
          />
          <Button
            title="Not progressing"
            size="sm"
            variant="outline"
            disabled={saving}
            onPress={() => moveTo('declined')}
            style={styles.flex}
          />
        </View>
      ) : null}
      {sheets}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  flex: { flex: 1 },
  sheet: { gap: Spacing.four, padding: Spacing.five },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stage: { gap: Spacing.three },
  stageLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  steps: { flexDirection: 'row', gap: Spacing.two },
});
