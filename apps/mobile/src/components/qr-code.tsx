import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { toQR } from 'toqr';

/** The blank border scanners need around a code, in modules. */
const QUIET = 4;

/**
 * A QR code for `value`, drawn with plain views: each row's dark runs are one view each. Always
 * black on white, whatever the theme, so any camera reads it. `size` is the whole square,
 * quiet border included.
 */
export function QrCode({ value, size }: { value: string; size: number }) {
  const { count, runs } = useMemo(() => {
    const modules = toQR(value);
    const n = Math.round(Math.sqrt(modules.length));
    const found: { x: number; y: number; length: number }[] = [];
    for (let y = 0; y < n; y++) {
      let x = 0;
      while (x < n) {
        if (!modules[y * n + x]) {
          x++;
          continue;
        }
        const start = x;
        while (x < n && modules[y * n + x]) x++;
        found.push({ x: start, y, length: x - start });
      }
    }
    return { count: n, runs: found };
  }, [value]);

  // Whole pixels per module, so neighbouring runs meet without hairline gaps.
  const cell = Math.floor(size / (count + QUIET * 2));
  const side = cell * (count + QUIET * 2);
  return (
    <View
      style={[styles.square, { width: side, height: side }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`QR code for ${value}`}>
      {runs.map((run) => (
        <View
          key={`${run.y}-${run.x}`}
          style={[
            styles.dark,
            {
              left: (run.x + QUIET) * cell,
              top: (run.y + QUIET) * cell,
              width: run.length * cell,
              height: cell,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  square: { backgroundColor: '#ffffff', borderRadius: 8 },
  dark: { position: 'absolute', backgroundColor: '#000000' },
});
