import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The Sign in with Google button. Apple has its own native button. */
export function SocialButton({
  label,
  onPress,
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}>
      {loading ? (
        <ActivityIndicator color={theme.text} />
      ) : (
        <View style={styles.row}>
          <GoogleMark />
          <Text variant="bodyStrong">{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Simple four-colour "G" built from text so we don't ship an image asset. */
function GoogleMark() {
  return (
    <View style={styles.gWrap}>
      <Text style={styles.g}>G</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  gWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  g: { fontSize: 17, lineHeight: 20, fontWeight: '800', color: '#4285F4' },
});
