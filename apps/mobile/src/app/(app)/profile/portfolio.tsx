import { PROFILE_LIMITS } from '@salonstaff/shared';
import { Image } from 'expo-image';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  Alert,
  BackHandler,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useToolbarIcon } from '@/components/header-items';
import { Icon } from '@/components/icon';
import { profileSection } from '@/components/needs-profile';
import { ProgressBar } from '@/components/progress-bar';
import { SortableGrid } from '@/components/sortable-grid';
import { ErrorBanner, ErrorView, LoadingView, StaleBanner } from '@/components/state-views';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { updateMyProfile, useMyProfile } from '@/hooks/use-my-profile';
import { useTheme } from '@/hooks/use-theme';
import { api, errorMessage, type MyProfile, type PortfolioItem, type UploadFile } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { mediaUrl } from '@/lib/config';
import { pickImages } from '@/lib/pick-image';

export default profileSection(PortfolioScreen);

/** A photo going up: faded, filling in as `progress` goes from 0 to 1. `problem` if it failed. */
type Upload = { key: string; file: UploadFile; progress: number; problem: string | null };

let uploadCount = 0;

/**
 * The photos going up, kept outside the screen: leaving Portfolio mid-upload doesn't lose their
 * tiles, and one that failed is still there, marked, on coming back.
 */
let uploads: Upload[] = [];
/** Whose they are: another account signing in on this phone starts with none. */
let uploadsOwner: string | null = null;
const uploadListeners = new Set<() => void>();

function setUploads(change: (prev: Upload[]) => Upload[]) {
  uploads = change(uploads);
  for (const listener of uploadListeners) listener();
}
function subscribeUploads(listener: () => void) {
  uploadListeners.add(listener);
  return () => uploadListeners.delete(listener);
}
const patchUpload = (key: string, change: Partial<Upload>) =>
  setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ...change } : u)));
const dropUpload = (key: string) => setUploads((prev) => prev.filter((u) => u.key !== key));

/** One at a time, in order; one that fails stays, marked, to try again or remove. */
async function send(list: Upload[]) {
  for (const upload of list) {
    patchUpload(upload.key, { progress: 0, problem: null });
    try {
      const item = await api.addPortfolioPhoto(upload.file, undefined, (progress) =>
        patchUpload(upload.key, { progress }),
      );
      updateMyProfile((full) => ({ ...full, portfolio: [...full.portfolio, item] }));
      dropUpload(upload.key);
    } catch (err) {
      patchUpload(upload.key, { problem: errorMessage(err) });
    }
  }
}

/**
 * Their portfolio as a grid. + (top right) adds photos, which go up at once, each with its own bar;
 * tapping a photo opens it to change its caption or delete it; holding one and dragging puts them
 * in order (the grid scrolls when it's dragged to the top or bottom); Select picks several to
 * delete together.
 */
function PortfolioScreen() {
  const theme = useTheme();
  const router = useRouter();
  const user = useUser();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const { data, error, loading, refreshing, reload, refresh, setData } = useMyProfile();
  const sent = useSyncExternalStore(subscribeUploads, () => uploads);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollOffset = useScrollOffset(scrollRef);

  useEffect(() => {
    if (uploadsOwner !== user.id) {
      uploadsOwner = user.id;
      setUploads(() => []);
    }
  }, [user.id]);

  // Android's back button leaves select mode first, not the screen.
  useFocusEffect(
    useCallback(() => {
      if (!selecting) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        setSelecting(false);
        setSelected(new Set());
        return true;
      });
      return () => back.remove();
    }, [selecting]),
  );

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={reload} />;
  if (!data) return null;
  const items = data.portfolio;
  const uploading = uploadsOwner === user.id ? sent : [];
  const byId = new Map(items.map((item) => [item.id, item]));
  const room = PROFILE_LIMITS.portfolio - items.length - uploading.length;
  const sending = uploading.some((u) => !u.problem);

  const setItems = (change: (items: PortfolioItem[]) => PortfolioItem[]) =>
    setData((prev) => (prev ? { ...prev, portfolio: change(prev.portfolio) } : prev));

  /** Several from the library at once, up to the room left (D-13's limit), sent straight away. */
  async function choose() {
    setProblem(null);
    try {
      const { files, tooBig } = await pickImages(room);
      if (tooBig) {
        setProblem(
          tooBig === 1
            ? 'One photo was over 8MB, so it was left out.'
            : `${tooBig} photos were over 8MB, so they were left out.`,
        );
      }
      if (!files.length) return;
      const added = files.map((file) => ({
        key: `upload-${(uploadCount += 1)}`,
        file,
        progress: 0,
        problem: null,
      }));
      setUploads((prev) => [...prev, ...added]);
      await send(added);
    } catch (err) {
      setProblem(errorMessage(err));
    }
  }

  function failedUpload(upload: Upload) {
    Alert.alert(
      'This photo didn’t go up',
      upload.problem ?? undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove it', style: 'destructive', onPress: () => dropUpload(upload.key) },
        { text: 'Try again', onPress: () => void send([upload]) },
      ],
      { cancelable: true },
    );
  }

  /** Shown in the new order at once; put back if the API refuses it. */
  async function reorder(ids: string[]) {
    setProblem(null);
    const before = items;
    setItems(() => ids.map((id) => byId.get(id)).filter((p): p is PortfolioItem => !!p));
    try {
      const full = await api.reorderPortfolio(ids);
      setData((prev) => (prev ? { ...prev, portfolio: full.portfolio } : prev));
    } catch (err) {
      setItems(() => before);
      setProblem(errorMessage(err));
    }
  }

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    // The header's count changes silently for a screen reader: say it.
    AccessibilityInfo.announceForAccessibility(
      next.size === 1 ? '1 photo selected' : `${next.size} photos selected`,
    );
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  function confirmDelete() {
    const n = selected.size;
    Alert.alert(n === 1 ? 'Delete this photo?' : `Delete ${n} photos?`, 'They come off your profile.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteSelected() },
    ]);
  }

  /** One by one: any that fail stay selected, to try again. */
  async function deleteSelected() {
    setProblem(null);
    setDeleting(true);
    let latest: MyProfile | null = null;
    const left = new Set(selected);
    try {
      for (const id of selected) {
        latest = await api.removePortfolioPhoto(id);
        left.delete(id);
        const done = latest;
        setData((prev) => (prev ? { ...prev, portfolio: done.portfolio } : prev));
      }
      stopSelecting();
    } catch (err) {
      setSelected(left);
      setProblem(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  const renderTile = (key: string, size: number) => {
    const upload = uploading.find((u) => u.key === key);
    if (upload) return <UploadTile upload={upload} size={size} onPress={() => failedUpload(upload)} />;
    const item = byId.get(key);
    if (!item) return null;
    const on = selected.has(item.id);
    return (
      <View style={[styles.tile, { backgroundColor: theme.surfaceMuted }]}>
        <Image
          source={{ uri: mediaUrl(item.imageUrl) }}
          style={[styles.image, selecting && on && styles.dimmed]}
          contentFit="cover"
          transition={150}
        />
        {selecting ? (
          <View
            style={[
              styles.check,
              on
                ? { backgroundColor: theme.brand, borderColor: theme.surface }
                : { borderColor: '#ffffff', backgroundColor: 'rgba(0, 0, 0, 0.15)' },
            ]}>
            {on ? <Icon name="check" size={14} color="#ffffff" /> : null}
          </View>
        ) : null}
      </View>
    );
  };

  const any = items.length + uploading.length > 0;
  const atLimit = items.length >= PROFILE_LIMITS.portfolio;
  /** "Photo 3 of 12", then its caption if it has one: photos without one don't all read the same. */
  const labelOf = (id: string) => {
    const caption = byId.get(id)?.caption;
    const place = `Photo ${items.findIndex((item) => item.id === id) + 1} of ${items.length}`;
    return caption ? `${place}: ${caption}` : place;
  };
  return (
    <View style={styles.flex}>
      {selecting ? (
        <Stack.Screen
          options={{ title: selected.size ? `${selected.size} selected` : 'Select photos' }}
        />
      ) : (
        <Stack.Screen options={{ title: 'Portfolio' }} />
      )}
      <PortfolioHeader
        selecting={selecting}
        canSelect={items.length > 0 && !sending}
        canAdd={room > 0 && !sending}
        onSelect={() => (selecting ? stopSelecting() : setSelecting(true))}
        onAdd={choose}
      />
      {/* Its own scroll view, not `Screen`: the grid scrolls it while a photo is dragged to an edge. */}
      <Animated.ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        scrollEnabled={!dragging}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.brand}
            colors={[theme.brand]}
          />
        }>
        <StaleBanner message={error} onRetry={reload} />
        {/* Above the grid: under 24 photos it would be off the screen. */}
        <ErrorBanner message={problem} />
        {any ? (
          <View style={styles.section}>
            <Text variant="smallStrong" color="textSecondary">
              {atLimit
                ? `${items.length} of ${PROFILE_LIMITS.portfolio} photos, which is the most. Delete one to add another.`
                : `${items.length} of ${PROFILE_LIMITS.portfolio} photos`}
            </Text>
            <SortableGrid
              keys={items.map((item) => item.id)}
              fixed={uploading.map((u) => u.key)}
              sortable={!selecting && !sending && items.length > 1}
              renderTile={renderTile}
              labelOf={labelOf}
              selectedOf={selecting ? (id) => selected.has(id) : undefined}
              scroller={{
                ref: scrollRef,
                offset: scrollOffset,
                // Android's header sits above the scroll view; iOS's floats over its top.
                top: headerHeight,
                bottom: windowHeight - insets.bottom,
              }}
              onPressTile={(id) =>
                selecting
                  ? toggle(id)
                  : router.push({ pathname: '/profile/portfolio-photo', params: { id } })
              }
              onReorder={reorder}
              onDragging={setDragging}
            />
            <Text variant="caption" color="textMuted">
              {selecting
                ? 'Tap photos to choose them.'
                : items.length > 1
                  ? 'Tap a photo to change its caption or delete it. Hold one and drag to move it.'
                  : 'Tap a photo to change its caption or delete it.'}
            </Text>
          </View>
        ) : (
          <Card>
            <Text variant="subheading">Show salons your work</Text>
            <Text color="textSecondary">
              {`Add up to ${PROFILE_LIMITS.portfolio} photos of your cuts, colour and styling.`}
            </Text>
            <Button title="Choose photos" icon="camera" onPress={choose} />
          </Card>
        )}
      </Animated.ScrollView>
      {selecting ? (
        <View
          style={[
            styles.bar,
            {
              paddingBottom: insets.bottom + Spacing.three,
              backgroundColor: theme.background,
              borderTopColor: theme.border,
            },
          ]}>
          <Button
            title={
              selected.size > 1
                ? `Delete ${selected.size} photos`
                : selected.size
                  ? 'Delete photo'
                  : 'Delete'
            }
            icon="trash"
            variant="danger"
            disabled={!selected.size}
            loading={deleting}
            onPress={confirmDelete}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Faded until it's in, its bar along the bottom; a failed one says so, and a tap offers what to do. */
function UploadTile({ upload, size, onPress }: { upload: Upload; size: number; onPress: () => void }) {
  const theme = useTheme();
  const failed = !!upload.problem;
  return (
    <Pressable
      onPress={failed ? onPress : undefined}
      disabled={!failed}
      accessibilityRole={failed ? 'button' : undefined}
      accessibilityLabel={failed ? 'Photo that didn’t go up' : 'Photo going up'}
      style={[styles.tile, { width: size, height: size, backgroundColor: theme.surfaceMuted }]}>
      {upload.file.uri ? (
        <Image
          source={{ uri: upload.file.uri }}
          style={[styles.image, { opacity: failed ? 0.3 : 0.3 + 0.7 * upload.progress }]}
          contentFit="cover"
        />
      ) : null}
      {failed ? (
        <View style={styles.center}>
          <View style={[styles.failed, { backgroundColor: theme.surface }]}>
            <Icon name="error" size={20} color={theme.danger} />
          </View>
        </View>
      ) : (
        <ProgressBar value={upload.progress} style={styles.progress} />
      )}
    </Pressable>
  );
}

/** Select (or Done) and +, top right: the toolbar on iOS, plain buttons on Android. */
function PortfolioHeader({
  selecting,
  canSelect,
  canAdd,
  onSelect,
  onAdd,
}: {
  selecting: boolean;
  canSelect: boolean;
  canAdd: boolean;
  onSelect: () => void;
  onAdd: () => void;
}) {
  const theme = useTheme();
  const addIcon = useToolbarIcon('add');
  const showSelect = selecting || canSelect;
  if (Platform.OS === 'ios') {
    return (
      <Stack.Toolbar placement="right">
        {showSelect ? (
          <Stack.Toolbar.Button variant={selecting ? 'done' : undefined} onPress={onSelect}>
            {selecting ? 'Done' : 'Select'}
          </Stack.Toolbar.Button>
        ) : null}
        {selecting ? null : (
          <Stack.Toolbar.Button
            icon={addIcon}
            accessibilityLabel="Add photos"
            disabled={!canAdd}
            onPress={onAdd}
          />
        )}
      </Stack.Toolbar>
    );
  }
  const right = () => (
    <View style={styles.headerRow}>
      {showSelect ? (
        <Pressable onPress={onSelect} hitSlop={8} accessibilityRole="button">
          <Text variant={selecting ? 'bodyStrong' : 'body'} style={{ color: theme.brand }}>
            {selecting ? 'Done' : 'Select'}
          </Text>
        </Pressable>
      ) : null}
      {selecting ? null : (
        <Pressable
          onPress={onAdd}
          disabled={!canAdd}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Add photos"
          accessibilityState={{ disabled: !canAdd }}>
          <Icon name="add" size={26} color={canAdd ? theme.text : theme.textMuted} />
        </Pressable>
      )}
    </View>
  );
  return <Stack.Screen options={{ headerRight: right }} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // As `Screen` lays its content out.
  content: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.four,
    gap: Spacing.four,
    paddingBottom: Spacing.seven,
  },
  section: { gap: Spacing.three },
  tile: { flex: 1, borderRadius: Radius.sm, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  dimmed: { opacity: 0.7 },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  failed: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  progress: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  bar: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
});
