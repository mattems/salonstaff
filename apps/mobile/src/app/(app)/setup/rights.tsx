import { RIGHT_TO_WORK } from '@salonstaff/shared';
import { useState } from 'react';

import { Button } from '@/components/button';
import { RadioList } from '@/components/radio-list';
import { SetupScreen } from '@/components/setup-screen';
import { ErrorBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { errorMessage } from '@/lib/api';
import { useSetup } from '@/lib/setup';

/**
 * Step 5: their right to work in Australia (D-08's declaration). The last thing a profile needs, so
 * continuing saves it.
 */
export default function SetupRightsScreen() {
  const { draft, update, next, saveProfile } = useSetup();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await saveProfile();
      next('rights');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SetupScreen
      step="rights"
      title="Can you work in Australia?"
      subtitle="Salons see this."
      footer={
        <>
          <ErrorBanner message={error} />
          <Button title="Continue" disabled={!draft.rightToWork} loading={saving} onPress={save} />
        </>
      }>
      <RadioList
        options={RIGHT_TO_WORK}
        value={draft.rightToWork}
        onChange={(rightToWork) => update({ rightToWork })}
      />
      {draft.rightToWork === 'needs_sponsorship' ? (
        <Text variant="small" color="textSecondary">
          You can still build your profile, and salons will see that you need sponsorship. When
          you apply for a job, we’ll ask you to confirm you have the right to work in Australia.
        </Text>
      ) : null}
    </SetupScreen>
  );
}
