import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The countries an account's mobile can be from (D-08): both may work in Australia. */
export const MOBILE_COUNTRIES = {
  au: { flag: '🇦🇺', code: '61', placeholder: '412 345 678', max: 9, name: 'Australia' },
  nz: { flag: '🇳🇿', code: '64', placeholder: '21 123 4567', max: 10, name: 'New Zealand' },
} as const;
export type MobileCountry = keyof typeof MOBILE_COUNTRIES;

/**
 * The digits after the country code, from whatever was typed, pasted or filled in: for Australia
 * "0412 345 678", "+61 412 345 678" and "412345678" all give "412345678".
 */
export function mobileDigits(text: string, country: MobileCountry = 'au'): string {
  const { code, max } = MOBILE_COUNTRIES[country];
  let digits = text.replace(/\D/g, '');
  if (digits.startsWith(code) && digits.length > max) digits = digits.slice(code.length);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, max);
}

/** The number in E.164, for the API: `+61412345678`. */
export const mobileE164 = (digits: string, country: MobileCountry) =>
  `+${MOBILE_COUNTRIES[country].code}${digits}`;

/** "412345678" → "412 345 678", "211234567" → "21 123 4567", as it's typed. */
function grouped(digits: string, country: MobileCountry): string {
  const cuts = country === 'au' ? [3, 6, 9] : [2, 5, 10];
  return [digits.slice(0, cuts[0]), digits.slice(cuts[0], cuts[1]), digits.slice(cuts[1], cuts[2])]
    .filter(Boolean)
    .join(' ');
}

type PhoneFieldProps = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  /** The digits after the country code (see `mobileDigits`). */
  digits: string;
  onChangeDigits: (digits: string) => void;
  country: MobileCountry;
  onChangeCountry: (country: MobileCountry) => void;
  error?: string | null;
  hint?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/**
 * A mobile number, with the country code already there: Australia's, or New Zealand's after a tap
 * on the flag.
 */
export function PhoneField({
  digits,
  onChangeDigits,
  country,
  onChangeCountry,
  error,
  hint,
  ref,
  ...rest
}: PhoneFieldProps) {
  const theme = useTheme();
  const current = MOBILE_COUNTRIES[country];
  const other: MobileCountry = country === 'au' ? 'nz' : 'au';
  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.box,
          { backgroundColor: theme.surface, borderColor: error ? theme.danger : theme.border },
        ]}>
        <Pressable
          onPress={() => {
            onChangeCountry(other);
            onChangeDigits(mobileDigits(digits, other));
          }}
          accessibilityRole="button"
          hitSlop={{ top: 6, bottom: 6 }}
          accessibilityLabel={`Country: ${current.name}, plus ${current.code}`}
          accessibilityHint={`Switches to ${MOBILE_COUNTRIES[other].name}, plus ${MOBILE_COUNTRIES[other].code}`}
          style={[styles.prefix, { borderRightColor: theme.border }]}>
          <Text variant="bodyStrong">{`${current.flag} +${current.code}`}</Text>
          {/* Two countries, so a tap swaps them: no list opens, and the icon doesn't promise one. */}
          <Icon name="swap" size={14} color={theme.textMuted} />
        </Pressable>
        <TextInput
          ref={ref}
          value={grouped(digits, country)}
          onChangeText={(t) => onChangeDigits(mobileDigits(t, country))}
          placeholder={current.placeholder}
          placeholderTextColor={theme.textMuted}
          selectionColor={theme.brand}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          accessibilityLabel={`Mobile number, after plus ${current.code}`}
          style={[styles.input, { color: theme.text }]}
          {...rest}
        />
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 60,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  prefix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.four,
    height: '100%',
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  input: {
    letterSpacing: 0, // See text-field.tsx: iOS reuses inputs and keeps an old spacing.
    flex: 1,
    height: '100%',
    paddingHorizontal: Spacing.four,
    fontSize: 20,
    fontWeight: '600',
    // No letter spacing or tabular figures: iOS doesn't give them to the placeholder.
  },
});
