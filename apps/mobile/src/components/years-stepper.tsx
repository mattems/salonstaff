import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const MAX_YEARS = 60;
/** Holding − or +: how long before it starts repeating, then how often. */
const HOLD_MS = 350;
const REPEAT_MS = 90;

/** Years of experience: − and + (hold either to keep going), or tap the number and type it. */
export function YearsStepper({ years, onChange }: { years: number; onChange: (years: number) => void }) {
  const theme = useTheme();
  /** What's in the box while it's being typed in (it can be empty); null shows `years`. */
  const [typed, setTyped] = useState<string | null>(null);

  // The latest count, for the repeat (its timer outlives the render that started it).
  const latest = useRef(years);
  useEffect(() => {
    latest.current = years;
  }, [years]);
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);
  function stop() {
    if (repeat.current) clearInterval(repeat.current);
    repeat.current = null;
  }
  useEffect(() => stop, []);

  function step(by: 1 | -1) {
    const next = Math.min(MAX_YEARS, Math.max(0, latest.current + by));
    if (next === latest.current) return stop();
    latest.current = next;
    setTyped(null);
    onChange(next);
  }

  function hold(by: 1 | -1) {
    stop();
    step(by);
    repeat.current = setInterval(() => step(by), REPEAT_MS);
  }

  function type(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 2);
    setTyped(digits);
    if (digits !== '') onChange(Math.min(MAX_YEARS, Number(digits)));
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.flex}>
        <Text variant="bodyStrong">Years of experience</Text>
        {/* The number is beside it. A second line either way, so the row doesn't jump. */}
        <Text variant="small" color="textSecondary">
          {years === 0 ? 'Under a year' : 'Roughly is fine'}
        </Text>
      </View>
      <Step
        icon="minus"
        label="One year less"
        disabled={years <= 0}
        onPress={() => step(-1)}
        onHold={() => hold(-1)}
        onRelease={stop}
      />
      <TextInput
        value={typed ?? String(years)}
        onChangeText={type}
        onBlur={() => setTyped(null)}
        keyboardType="number-pad"
        maxLength={2}
        selectTextOnFocus
        selectionColor={theme.brand}
        accessibilityLabel="Years of experience"
        accessibilityHint="Type a number, or use the buttons either side"
        style={[styles.count, { color: theme.text }]}
      />
      <Step
        icon="add"
        label="One year more"
        disabled={years >= MAX_YEARS}
        onPress={() => step(1)}
        onHold={() => hold(1)}
        onRelease={stop}
      />
    </View>
  );
}

function Step({
  icon,
  label,
  disabled,
  onPress,
  onHold,
  onRelease,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
  /** Held down: keep stepping until `onRelease`. */
  onHold: () => void;
  onRelease: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onHold}
      delayLongPress={HOLD_MS}
      onPressOut={onRelease}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: theme.brandSoft, opacity: disabled ? 0.35 : pressed ? 0.7 : 1 },
      ]}>
      <Icon name={icon} size={16} color={theme.brand} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  step: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  // The heading's size and weight. A fixed height with no padding keeps Android's input from
  // growing the row.
  count: {
    letterSpacing: 0, // See text-field.tsx: iOS reuses inputs and keeps an old spacing.
    minWidth: 36,
    height: 40,
    padding: 0,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
