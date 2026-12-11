import { type ComponentRef, type Ref, useEffect, useState } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Seconds before another code can be asked for. */
export const RESEND_SECONDS = 30;

/** Counts down from `RESEND_SECONDS`; `restart` after sending another code. */
export function useResendCooldown(): { cooldown: number; restart: () => void } {
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  return { cooldown, restart: () => setCooldown(RESEND_SECONDS) };
}

type CodeInputProps = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  value: string;
  /** Digits only, six at most. */
  onChangeCode: (code: string) => void;
  invalid?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/** The 6-digit code from a text or an email: the same box wherever one is asked for. */
export function CodeInput({ value, onChangeCode, invalid, ref, style, ...rest }: CodeInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      ref={ref}
      value={value}
      onChangeText={(text) => onChangeCode(text.replace(/\D/g, '').slice(0, 6))}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete={Platform.select({ ios: 'one-time-code', default: 'sms-otp' })}
      maxLength={6}
      placeholder="••••••"
      placeholderTextColor={theme.textMuted}
      selectionColor={theme.brand}
      accessibilityLabel="6-digit code"
      style={[
        styles.input,
        {
          color: theme.text,
          backgroundColor: theme.surface,
          borderColor: invalid ? theme.danger : theme.border,
        },
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    height: 64,
    borderWidth: 1,
    borderRadius: Radius.lg,
    fontSize: 30,
    fontWeight: '600',
    letterSpacing: 12,
    // The spacing comes after each digit, so the same on the left keeps the code centred.
    paddingLeft: 12,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
