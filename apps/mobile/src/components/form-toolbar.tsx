import { useRouter } from 'expo-router';

import { HeaderTextButton } from '@/components/header-items';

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
        <HeaderTextButton
          placement="left"
          title="Cancel"
          onPress={() => router.back()}
          disabled={busy}
        />
      ) : null}
      <HeaderTextButton
        placement="right"
        title={title}
        done
        disabled={!ready || busy}
        onPress={onSave}
      />
    </>
  );
}
