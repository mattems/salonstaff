import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { useTheme } from '@/hooks/use-theme';

export type RingTone = 'success' | 'info' | 'warning';

/**
 * A score out of 100 as a number in a ring, the ring filled clockwise from the top as far as the
 * score, in a tone's colour on its soft colour. Drawn with views (no SVG in the app): each half of
 * the ring is a half disc turned into view behind a half-width window, and a disc in the middle
 * (the card's colour, `background`) leaves the ring.
 */
export function ScoreRing({
  score,
  tone,
  size = 32,
  stroke = 3,
  background,
  accessibilityLabel,
}: {
  score: number;
  tone: RingTone;
  size?: number;
  stroke?: number;
  /** What's behind it: the middle is filled with this. */
  background: string;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const fg = theme[tone];
  const track = theme[`${tone}Soft` as const];
  const half = size / 2;
  const turn = (Math.max(0, Math.min(score, 100)) / 100) * 360;
  const halfDisc = { width: half, height: size, backgroundColor: fg };
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? `${score} out of 100`}
      style={{ width: size, height: size, borderRadius: half, backgroundColor: track, overflow: 'hidden' }}>
      {/* The right half, 0 to 180°: the left half disc turned round into it. */}
      <View style={[styles.window, { left: half, width: half, height: size }]}>
        <View
          style={[
            halfDisc,
            styles.disc,
            {
              left: -half,
              borderTopLeftRadius: half,
              borderBottomLeftRadius: half,
              transformOrigin: 'right center',
              transform: [{ rotate: `${Math.min(turn, 180)}deg` }],
            },
          ]}
        />
      </View>
      {/* The left half, 180 to 360°: the right half disc turned round into it. */}
      <View style={[styles.window, { left: 0, width: half, height: size }]}>
        <View
          style={[
            halfDisc,
            styles.disc,
            {
              left: half,
              borderTopRightRadius: half,
              borderBottomRightRadius: half,
              transformOrigin: 'left center',
              transform: [{ rotate: `${Math.max(turn - 180, 0)}deg` }],
            },
          ]}
        />
      </View>
      <View
        style={[
          styles.middle,
          {
            top: stroke,
            left: stroke,
            width: size - stroke * 2,
            height: size - stroke * 2,
            borderRadius: half - stroke,
            backgroundColor: background,
          },
        ]}>
        <Text
          variant="caption"
          style={[styles.number, { color: fg, fontSize: size * 0.34, lineHeight: size * 0.42 }]}>
          {score}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', top: 0, overflow: 'hidden' },
  disc: { position: 'absolute', top: 0 },
  middle: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  number: { fontWeight: '700', fontVariant: ['tabular-nums'] },
});
