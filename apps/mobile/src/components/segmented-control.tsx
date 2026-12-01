import { SegmentedControl as NativeSegmentedControl } from '@expo/ui/community/segmented-control';

import { useIsDark } from '@/hooks/use-theme';

type Segment<V extends string> = { value: V; label: string };

/** One of a few choices, side by side: the phone's own segmented control. */
export function SegmentedControl<V extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
}: {
  segments: readonly Segment<V>[];
  value: V;
  onChange: (value: V) => void;
  /** What the choice is, for VoiceOver. */
  accessibilityLabel?: string;
}) {
  const dark = useIsDark();
  return (
    <NativeSegmentedControl
      values={segments.map((s) => s.label)}
      selectedIndex={Math.max(0, segments.findIndex((s) => s.value === value))}
      onChange={(event) => {
        const segment = segments[event.nativeEvent.selectedSegmentIndex];
        if (segment) onChange(segment.value);
      }}
      // Follows the app's own light or dark choice, which can differ from the phone's.
      appearance={dark ? 'dark' : 'light'}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
