import { JOB_ROLE_GROUPS, type JobRole, offeredRoles } from '@salonstaff/shared';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { SetupScreen } from '@/components/setup-screen';
import { Text } from '@/components/text';
import { YearsStepper } from '@/components/years-stepper';
import { Spacing } from '@/constants/theme';
import { useUser } from '@/lib/auth';
import { useSetup } from '@/lib/setup';

const MAX_ROLES = 6;

/** Step 3: how long they've been doing it, then the roles they're after. */
export default function SetupWorkScreen() {
  const { draft, update, next } = useSetup();
  const { jobRoles } = useUser();
  // Roles not retired, and any retired one already chosen (D-72), under their headings.
  const roles = offeredRoles(jobRoles, draft.roles);
  const groups = JOB_ROLE_GROUPS.map(({ value, label }) => ({
    value,
    label,
    roles: roles.filter((r) => r.group === value),
  })).filter((g) => g.roles.length > 0);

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

      {groups.map((group) => (
        <View key={group.value} style={styles.group}>
          <Text variant="overline" color="textMuted">
            {group.label}
          </Text>
          <View style={styles.chips}>
            {group.roles.map((r) => {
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
