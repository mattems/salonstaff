import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, type ImageSourcePropType, PixelRatio, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** A tab bar icon's size, in points. */
const SIZE = 28;

/**
 * Their photo as a round tab bar icon. The tab bar shows an image as it is, so the photo is drawn
 * in a circle out of sight and saved as a small PNG, which `onIcon` gets (null without a photo,
 * or if that fails: the tab keeps its symbol). Renders nothing visible.
 */
export function TabAvatar({
  uri,
  onIcon,
}: {
  uri: string | null;
  onIcon: (icon: ImageSourcePropType | null) => void;
}) {
  const view = useRef<ComponentRef<typeof View>>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const report = useRef(onIcon);
  useEffect(() => {
    report.current = onIcon;
  });

  useEffect(() => {
    if (!uri) report.current(null);
  }, [uri]);

  useEffect(() => {
    if (!uri || loaded !== uri) return;
    let current = true;
    captureRef(view, { format: 'png', result: 'tmpfile' })
      .then((file) => {
        if (current)
          report.current({ uri: file, width: SIZE, height: SIZE, scale: PixelRatio.get() });
      })
      .catch(() => {
        if (current) report.current(null);
      });
    return () => {
      current = false;
    };
  }, [uri, loaded]);

  if (!uri) return null;
  return (
    <View ref={view} collapsable={false} style={styles.offscreen} pointerEvents="none">
      <Image
        source={{ uri }}
        style={styles.photo}
        // Android fades a loaded image in over 300ms; a capture during the fade is a dim photo.
        fadeDuration={0}
        onLoad={() => setLoaded(uri)}
        onError={() => report.current(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Off screen, not hidden: a hidden view draws nothing to capture.
  offscreen: { position: 'absolute', left: -1000, top: 0, width: SIZE, height: SIZE },
  photo: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
});
