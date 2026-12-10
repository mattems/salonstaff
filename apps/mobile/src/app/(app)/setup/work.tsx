import { JOB_ROLES, type JobRole } from '@salonstaff/shared';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { SetupScreen } from '@/components/setup-screen';
import { Text } from '@/components/text';
import { YearsStepper } from '@/components/years-stepper';
import { Spacing } from '@/constants/theme';
import { useSetup } from '@/lib/setup';

const MAX_ROLES = 6;
const GROUPS = [
  { group: 'hair', label: 'Hair' },
  { group: 'beauty', label: 'Beauty' },
  { group: 'salon', label: 'Salon' },
] as const;

/** Step 3: how long they've been doing it, then the roles they're after. */
export default function SetupWorkScreen() {
  const { draft, update, next } = useSetup();

  function toggle(role: JobRole) {
    const has = draft.roles.includes(role);
    if (!has && draft.roles.length >= MAX_ROLES) return;
    update({ roles: has ? draft.roles.filter((r) => r !== role) : [...draft.roles, role] });
  }

  return (
    <SetupScreen
      step="work"
      title="Tell us about your work"
      subtitle={`How long you’ve been at it, and up to ${MAX_ROLES} roles you’re after.`}
      footer={
        <Button
          title="Continue"
          disabled={draft.roles.length === 0}
          onPress={() => next('work')}
        />
      }>
      <View style={styles.yearsBox}>
        <YearsStepper years={draft.yearsExperience} onChange={(yearsExperience) => update({ yearsExperience })} />
      </View>

      {GROUPS.map(({ group, label }) => (
        <View key={group} style={styles.group}>
          <Text variant="overline" color="textMuted">
            {label}
          </Text>
          <View style={styles.chips}>
            {JOB_ROLES.filter((r) => r.group === group).map((r) => {
              const selected = draft.roles.includes(r.value);
              return (
                <Chip
                  key={r.value}
                  icon={selected ? 'check' : undefined}
                  label={r.label}
                  selected={selected}
                  disabled={!selected && draft.roles.length >= MAX_ROLES}
                  onPress={() => toggle(r.value)}
                />
              );
            })}
          </View>
        </View>
      ))}
    </SetupScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  yearsBox: { marginBottom: Spacing.two },
});
