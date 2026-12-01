import { Stack, useRouter } from 'expo-router';

/**
 * A form's header buttons, the same on every form: Save (or Add, Send) on the right, enabled only
 * once there's something to save; on a sheet, Cancel on the left. Pair it with `useDiscardPrompt`,
 * so leaving with changes asks first.
 */
export function FormToolbar({
  title = 'Save',
  ready,
  busy,
  onSave,
  cancel,
}: {
  title?: string;
  /** Something has changed (or, on a new item, everything required is filled in). */
  ready: boolean;
  busy: boolean;
  onSave: () => void;
  /** A Cancel button, for a form shown as a sheet. */
  cancel?: boolean;
}) {
  const router = useRouter();
  return (
    <>
      {cancel ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button onPress={() => router.back()} disabled={busy}>
            Cancel
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button variant="done" disabled={!ready || busy} onPress={onSave}>
          {title}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  );
}
