import { MenuView } from '@expo/ui/community/menu';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FIELD_ROW } from '@/components/date-field';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** How far back the year menu goes. */
const YEARS_BACK = 50;

/** A month as a number that orders: 2022 * 12 + 2 for March 2022. */
const ordinal = (date: Date) => date.getFullYear() * 12 + date.getMonth();

/**
 * A month and year, with no day (a role's start and end). Neither platform's date picker picks a
 * month alone, so the label sits on the left and the month and year on the right, each a capsule
 * that opens a native menu. `value` and `onChange` use the first of the month. `value` may be null
 * (not chosen yet): the capsules then say "Month" and "Year", and `onChange` waits for both.
 */
export function MonthField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  error,
}: {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  error?: string | null;
}) {
  const theme = useTheme();
  // The half chosen so far, while there's no value yet.
  const [half, setHalf] = useState<{ month?: number; year?: number }>({});
  const month = value ? value.getMonth() : half.month;
  const year = value ? value.getFullYear() : half.year;
  const lowest = minimumDate ? ordinal(minimumDate) : -Infinity;
  const highest = maximumDate ? ordinal(maximumDate) : Infinity;

  // Picking a year can land outside the range (March of this year, when it's only January):
  // the month moves to the nearest one allowed.
  const pick = (y: number | undefined, m: number | undefined) => {
    if (y === undefined || m === undefined) {
      setHalf({ year: y, month: m });
      return;
    }
    const n = Math.min(Math.max(y * 12 + m, lowest), highest);
    onChange(new Date(Math.floor(n / 12), n % 12, 1));
  };

  const lastYear = maximumDate?.getFullYear() ?? new Date().getFullYear();
  const firstYear = Math.min(minimumDate?.getFullYear() ?? lastYear - YEARS_BACK, year ?? lastYear);
  const years: number[] = [];
  for (let y = lastYear; y >= firstYear; y--) years.push(y);

  const capsule = { backgroundColor: theme.surfaceMuted };
  return (
    <View style={styles.wrap}>
      <View
        style={[
          FIELD_ROW,
          { backgroundColor: theme.surface, borderColor: error ? theme.danger : theme.border },
        ]}>
        <Text style={styles.flex}>{label}</Text>
        <View style={styles.pair}>
          <MenuView
            title={`${label}: month`}
            actions={MONTHS.map((name, m) => {
              // Without a year yet, every month can be picked: the year then settles it.
              const n = year === undefined ? null : year * 12 + m;
              return {
                id: String(m),
                title: name,
                state: m === month ? 'on' : 'off',
                attributes: { disabled: n !== null && (n < lowest || n > highest) },
              };
            })}
            onPressAction={({ nativeEvent }) => pick(year, Number(nativeEvent.event))}>
            <View
              style={[styles.value, capsule]}
              accessible
              accessibilityRole="button"
              accessibilityLabel={
                month === undefined ? `${label} month: not chosen` : `${label} month: ${MONTHS[month]}. Change`
              }>
              <Text variant="bodyStrong" color={month === undefined ? 'textMuted' : 'text'}>
                {month === undefined ? 'Month' : MONTHS[month]}
              </Text>
            </View>
          </MenuView>
          <MenuView
            title={`${label}: year`}
            actions={years.map((y) => ({
              id: String(y),
              title: String(y),
              state: y === year ? 'on' : 'off',
            }))}
            onPressAction={({ nativeEvent }) => pick(Number(nativeEvent.event), month)}>
            <View
              style={[styles.value, capsule]}
              accessible
              accessibilityRole="button"
              accessibilityLabel={
                year === undefined ? `${label} year: not chosen` : `${label} year: ${year}. Change`
              }>
              <Text variant="bodyStrong" color={year === undefined ? 'textMuted' : 'text'}>
                {year === undefined ? 'Year' : year}
              </Text>
            </View>
          </MenuView>
        </View>
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: Spacing.one + 2 },
  // Like the date field's capsule, so the two rows match.
  value: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two - 1,
    borderRadius: Radius.sm,
    // A 44pt target for a small capsule.
    minHeight: 44,
    justifyContent: 'center',
  },
  // The two capsules sit closer together than the label and the capsules.
  pair: { flexDirection: 'row', gap: Spacing.two },
});
