import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function LoadingView() {
  const theme = useTheme();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={theme.brand} />
    </View>
  );
}

export function EmptyView({
  icon,
  title,
  body,
  actionLabel,
  onAction,
  actionLoading,
}: {
  icon: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionLoading?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.center}>
      <View style={[styles.iconCircle, { backgroundColor: theme.brandSoft }]}>
        <Icon name={icon} size={28} color={theme.brand} />
      </View>
      <Text variant="heading" style={styles.centerText}>
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" style={styles.centerText}>
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          loading={actionLoading}
          variant="secondary"
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

/** The server's own words for "it broke": said once, by the title, not twice. */
const GENERIC = /^something went wrong/i;

/** A screen that couldn't load. "Try again" shows it is working until the request ends. */
export function ErrorView({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void | Promise<unknown>;
}) {
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    if (!onRetry || retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  }
  return (
    <EmptyView
      icon="error"
      title="Couldn’t load this"
      body={GENERIC.test(message) ? 'Something went wrong on our side. Try again in a moment.' : message}
      actionLabel={onRetry ? 'Try again' : undefined}
      onAction={onRetry ? () => void retry() : undefined}
      actionLoading={retrying}
    />
  );
}

/**
 * What's on screen is from an earlier load: the refresh failed. Goes at the top of a list or
 * screen whenever `useRequest` has both `data` and `error`.
 */
export function StaleBanner({
  message,
  onRetry,
}: {
  message: string | null | undefined;
  onRetry?: () => void | Promise<unknown>;
}) {
  const theme = useTheme();
  const [retrying, setRetrying] = useState(false);
  if (!message) return null;
  async function retry() {
    if (!onRetry || retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  }
  return (
    <View style={[styles.banner, styles.stale, { backgroundColor: theme.dangerSoft }]} accessibilityRole="alert">
      <Icon name="error" size={18} color={theme.danger} />
      <Text variant="small" color="danger" style={styles.flex}>
        Couldn’t refresh, so this may be out of date.
      </Text>
      {onRetry ? (
        <Button title="Try again" variant="ghost" size="sm" loading={retrying} onPress={() => void retry()} />
      ) : null}
    </View>
  );
}

/** Inline error box for forms. */
export function ErrorBanner({ message }: { message: string | null | undefined }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: theme.dangerSoft }]} accessibilityRole="alert">
      <Icon name="error" size={18} color={theme.danger} />
      <Text variant="small" color="danger" style={styles.flex}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.six,
    gap: Spacing.three,
    minHeight: 320,
  },
  centerText: { textAlign: 'center' },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  action: { marginTop: Spacing.three },
  banner: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'flex-start',
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
  stale: { alignItems: 'center' },
  flex: { flex: 1 },
});
