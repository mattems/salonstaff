import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const GAP = 4;
const COLUMNS = 3;
/** How long a tile is held before it lifts and follows the finger. */
const HOLD_MS = 280;

/** Where tile `index` sits, from the grid's top left. */
function slot(index: number, size: number) {
  'worklet';
  return {
    x: (index % COLUMNS) * (size + GAP),
    y: Math.floor(index / COLUMNS) * (size + GAP),
  };
}

/** `order` with `key` moved to `to`. */
function moved(order: string[], key: string, to: number): string[] {
  'worklet';
  const next = order.filter((k) => k !== key);
  next.splice(to, 0, key);
  return next;
}

/**
 * A square 3-column grid whose tiles can be put in order: hold one until it lifts, then drag it
 * (`sortable`). Tapping a tile calls `onPressTile`. `fixed` tiles (photos still uploading) come
 * after the others and don't move. `onDragging` says when a drag starts and ends, so the screen
 * can stop scrolling meanwhile. Screen readers get "Move earlier" and "Move later" actions instead.
 */
export function SortableGrid({
  keys,
  fixed = [],
  sortable,
  renderTile,
  labelOf,
  onPressTile,
  onReorder,
  onDragging,
}: {
  keys: string[];
  fixed?: string[];
  sortable: boolean;
  renderTile: (key: string, size: number) => ReactNode;
  labelOf: (key: string) => string;
  onPressTile: (key: string) => void;
  onReorder: (keys: string[]) => void;
  onDragging?: (dragging: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const size = width ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0;
  const order = useSharedValue(keys);
  const joined = keys.join(',');
  useEffect(() => {
    order.set(keys);
    // `joined` stands for `keys`: a new array with the same keys changes nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, order]);

  const count = keys.length + fixed.length;
  const rows = Math.ceil(count / COLUMNS);
  const height = rows ? rows * size + (rows - 1) * GAP : 0;

  const drop = (next: string[]) => {
    onDragging?.(false);
    if (next.join(',') !== joined) onReorder(next);
  };
  const nudge = (key: string, by: number) => {
    const to = keys.indexOf(key) + by;
    if (to >= 0 && to < keys.length) onReorder(moved(keys, key, to));
  };

  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {size > 0
        ? keys.map((key) => (
            <SortableTile
              key={key}
              id={key}
              order={order}
              size={size}
              sortable={sortable}
              label={labelOf(key)}
              onPress={() => onPressTile(key)}
              onLift={() => onDragging?.(true)}
              onDrop={drop}
              onNudge={(by) => nudge(key, by)}>
              {renderTile(key, size)}
            </SortableTile>
          ))
        : null}
      {size > 0
        ? fixed.map((key, i) => {
            const at = slot(keys.length + i, size);
            return (
              <View
                key={key}
                style={[styles.tile, { width: size, height: size, left: at.x, top: at.y }]}>
                {renderTile(key, size)}
              </View>
            );
          })
        : null}
    </View>
  );
}

function SortableTile({
  id,
  order,
  size,
  sortable,
  label,
  onPress,
  onLift,
  onDrop,
  onNudge,
  children,
}: {
  id: string;
  order: SharedValue<string[]>;
  size: number;
  sortable: boolean;
  label: string;
  onPress: () => void;
  onLift: () => void;
  onDrop: (order: string[]) => void;
  onNudge: (by: number) => void;
  children: ReactNode;
}) {
  const dragging = useSharedValue(false);
  const lift = useSharedValue(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  // Where the finger first touched (on screen), and the tile's place then.
  const touchX = useSharedValue(0);
  const touchY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  // The handlers below run on the UI thread; these run back on the JS thread.
  const lifted = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onLift();
  };

  const pan = usePanGesture({
    enabled: sortable,
    activateAfterLongPress: HOLD_MS,
    onBegin: (e) => {
      touchX.value = e.absoluteX;
      touchY.value = e.absoluteY;
    },
    onActivate: () => {
      const at = slot(order.get().indexOf(id), size);
      startX.value = at.x;
      startY.value = at.y;
      x.value = at.x;
      y.value = at.y;
      dragging.value = true;
      lift.value = withTiming(1, { duration: 120 });
      scheduleOnRN(lifted);
    },
    onUpdate: (e) => {
      // From the first touch, not from the lift: a finger that wandered while holding still lines up.
      x.value = startX.value + e.absoluteX - touchX.value;
      y.value = startY.value + e.absoluteY - touchY.value;
      const n = order.get().length;
      const column = Math.min(COLUMNS - 1, Math.max(0, Math.round(x.value / (size + GAP))));
      const row = Math.max(0, Math.round(y.value / (size + GAP)));
      const to = Math.min(n - 1, row * COLUMNS + column);
      if (to !== order.get().indexOf(id)) order.set(moved(order.get(), id, to));
    },
    onDeactivate: () => {
      dragging.value = false;
      lift.value = withTiming(0, { duration: 220 });
      scheduleOnRN(onDrop, order.get());
    },
  });
  const tap = useTapGesture({
    maxDuration: HOLD_MS,
    onActivate: () => {
      scheduleOnRN(onPress);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  // `order` is a prop: `get()` and `set()` rather than `.value`, which React Compiler would read
  // while rendering, to memoise these callbacks on it (Reanimated warns of that).
  const style = useAnimatedStyle(() => {
    // Lifted: under the finger. Otherwise its place in the order, gliding there as others move.
    const at = slot(order.get().indexOf(id), size);
    return {
      zIndex: lift.value > 0 ? 10 : 0,
      opacity: 1 - lift.value * 0.1,
      transform: [
        { translateX: dragging.value ? x.value : withTiming(at.x, { duration: 200 }) },
        { translateY: dragging.value ? y.value : withTiming(at.y, { duration: 200 }) },
        { scale: 1 + lift.value * 0.06 },
      ],
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[styles.tile, { width: size, height: size }, style]}
        accessible
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
        accessibilityActions={[
          { name: 'activate' },
          ...(sortable
            ? [
                { name: 'moveEarlier', label: 'Move earlier' },
                { name: 'moveLater', label: 'Move later' },
              ]
            : []),
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate') onPress();
          else if (e.nativeEvent.actionName === 'moveEarlier') onNudge(-1);
          else if (e.nativeEvent.actionName === 'moveLater') onNudge(1);
        }}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', left: 0, top: 0 },
});
