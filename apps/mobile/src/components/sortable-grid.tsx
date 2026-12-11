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
  type AnimatedRef,
  scrollTo,
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const GAP = 4;
const COLUMNS = 3;
/** How long a tile is held before it lifts and follows the finger. */
const HOLD_MS = 280;
/** A lifted tile held this close to the top or bottom of the screen scrolls the grid. */
const EDGE = 90;
/** The fastest it scrolls, in points a millisecond, with the finger right at the edge. */
const EDGE_SPEED = 0.7;

/**
 * The scroll view the grid sits in, so a tile dragged to the top or bottom of the screen can scroll
 * it (a full portfolio is taller than the screen). `top` and `bottom` are where its visible part
 * starts and ends on screen (under the header, above the home bar).
 */
export type GridScroller = {
  ref: AnimatedRef<Animated.ScrollView>;
  /** Its scroll position (`useScrollOffset`). */
  offset: SharedValue<number>;
  top: number;
  bottom: number;
};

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
 * can stop scrolling meanwhile; with `scroller`, a tile dragged to the screen's top or bottom edge
 * scrolls the grid itself. Screen readers get "Move earlier" and "Move later" actions instead, and
 * `selectedOf` says which tiles are selected.
 */
export function SortableGrid({
  keys,
  fixed = [],
  sortable,
  renderTile,
  labelOf,
  selectedOf,
  onPressTile,
  onReorder,
  onDragging,
  scroller,
}: {
  keys: string[];
  fixed?: string[];
  sortable: boolean;
  renderTile: (key: string, size: number) => ReactNode;
  labelOf: (key: string) => string;
  /** While choosing tiles: whether this one is chosen (announced as selected or not). */
  selectedOf?: (key: string) => boolean;
  onPressTile: (key: string) => void;
  onReorder: (keys: string[]) => void;
  onDragging?: (dragging: boolean) => void;
  scroller?: GridScroller;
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
              selected={selectedOf?.(key)}
              scroller={scroller}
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
  selected,
  scroller,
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
  selected?: boolean;
  scroller?: GridScroller;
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
  // Where the finger is now (on screen), and how far the grid was scrolled when the tile lifted.
  const fingerX = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const startOffset = useSharedValue(0);
  // `scroller` and `order` are props: their shared values are read with `get()`, never `.value`
  // (React Compiler would read `.value` while rendering, to memoise on it).
  const scrollRef = scroller?.ref;
  const scrollOffset = scroller?.offset;
  const edgeTop = scroller?.top ?? 0;
  const edgeBottom = scroller?.bottom ?? 0;

  /** Puts the lifted tile under the finger, and makes room for it where it now is. */
  const follow = () => {
    'worklet';
    // The grid scrolling under a still finger moves the tile along it by as much.
    const scrolled = scrollOffset ? scrollOffset.get() - startOffset.get() : 0;
    // From the first touch, not from the lift: a finger that wandered while holding still lines up.
    x.set(startX.get() + fingerX.get() - touchX.get());
    y.set(startY.get() + fingerY.get() - touchY.get() + scrolled);
    const n = order.get().length;
    const column = Math.min(COLUMNS - 1, Math.max(0, Math.round(x.get() / (size + GAP))));
    const row = Math.max(0, Math.round(y.get() / (size + GAP)));
    const to = Math.min(n - 1, row * COLUMNS + column);
    if (to !== order.get().indexOf(id)) order.set(moved(order.get(), id, to));
  };

  // While a tile is lifted: near the top or bottom edge the grid scrolls, faster the nearer, and
  // the tile keeps its place under the finger (which sends no events while it's held still).
  const frame = useFrameCallback((info) => {
    if (!dragging.get() || !scrollRef || !scrollOffset) return;
    const at = fingerY.get();
    // How far into the top edge (negative) or the bottom one (positive), from 0 to 1.
    let over = 0;
    if (at < edgeTop + EDGE) over = (at - edgeTop - EDGE) / EDGE;
    else if (at > edgeBottom - EDGE) over = (at - edgeBottom + EDGE) / EDGE;
    if (over !== 0) {
      const speed = Math.max(-1, Math.min(1, over)) * EDGE_SPEED;
      const now = scrollOffset.get();
      // Past either end the scroll view itself stops.
      scrollTo(scrollRef, 0, now + speed * Math.min(info.timeSincePreviousFrame ?? 16, 32), false);
    }
    follow();
  }, false);

  // The handlers below run on the UI thread; these run back on the JS thread.
  const lifted = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (scroller) frame.setActive(true);
    onLift();
  };
  const dropped = (next: string[]) => {
    frame.setActive(false);
    onDrop(next);
  };

  const pan = usePanGesture({
    enabled: sortable,
    activateAfterLongPress: HOLD_MS,
    onBegin: (e) => {
      touchX.set(e.absoluteX);
      touchY.set(e.absoluteY);
      fingerX.set(e.absoluteX);
      fingerY.set(e.absoluteY);
    },
    onActivate: () => {
      const at = slot(order.get().indexOf(id), size);
      startX.set(at.x);
      startY.set(at.y);
      x.set(at.x);
      y.set(at.y);
      startOffset.set(scrollOffset ? scrollOffset.get() : 0);
      dragging.set(true);
      lift.set(withTiming(1, { duration: 120 }));
      scheduleOnRN(lifted);
    },
    onUpdate: (e) => {
      fingerX.set(e.absoluteX);
      fingerY.set(e.absoluteY);
      follow();
    },
    onDeactivate: () => {
      dragging.set(false);
      lift.set(withTiming(0, { duration: 220 }));
      scheduleOnRN(dropped, order.get());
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
      zIndex: lift.get() > 0 ? 10 : 0,
      opacity: 1 - lift.get() * 0.1,
      transform: [
        { translateX: dragging.get() ? x.get() : withTiming(at.x, { duration: 200 }) },
        { translateY: dragging.get() ? y.get() : withTiming(at.y, { duration: 200 }) },
        { scale: 1 + lift.get() * 0.06 },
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
        accessibilityState={selected === undefined ? undefined : { selected }}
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
