import { continueList, type TextSelection, toggleList, toggleMarker } from '@salonstaff/shared';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { RichText } from '@/components/rich-text';
import { Text } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Edit = { text: string; selection: TextSelection };

/** The bar's buttons: each changes the text around the caret or selection. */
const TOOLS: { icon: IconName; label: string; edit: (text: string, at: TextSelection) => Edit }[] = [
  { icon: 'bold', label: 'Bold', edit: (text, at) => toggleMarker(text, at, '**') },
  { icon: 'italic', label: 'Italic', edit: (text, at) => toggleMarker(text, at, '*') },
  { icon: 'listBullet', label: 'Bulleted list', edit: (text, at) => toggleList(text, at, 'bullets') },
  { icon: 'listNumber', label: 'Numbered list', edit: (text, at) => toggleList(text, at, 'numbers') },
];

/**
 * A job ad's formatted text (D-54), as the website's editor allows: bold, italic, bulleted and
 * numbered lists. The text is written as it's stored (`**bold**`, `- item`); the bar above it puts
 * the marks in, Return carries a list on, and Preview shows it as job seekers will see it.
 */
export function RichTextField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  maxLength?: number;
}) {
  const theme = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [preview, setPreview] = useState(false);
  // Where the caret or selection is now, and one the bar has just set (then let go of, so typing
  // moves it as usual).
  const selection = useRef<TextSelection>({ start: value.length, end: value.length });
  const [placed, setPlaced] = useState<TextSelection | undefined>();
  // The text as last typed: keys can come faster than renders, and Return has to be told apart
  // from the text just before it, not from what the last render saw.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);

  function change(text: string) {
    latest.current = text;
    onChangeText(text);
  }

  function apply(edit: Edit) {
    change(edit.text);
    selection.current = edit.selection;
    setPlaced(edit.selection);
  }

  return (
    <View style={styles.wrap}>
      <Text variant="smallStrong" color="textSecondary">
        {label}
      </Text>
      <View
        style={[
          styles.box,
          { backgroundColor: theme.surface, borderColor: error ? theme.danger : theme.border },
        ]}>
        <View style={[styles.bar, { borderBottomColor: theme.border }]}>
          {TOOLS.map((tool) => (
            <Pressable
              key={tool.icon}
              onPress={() => {
                apply(tool.edit(latest.current, selection.current));
                input.current?.focus();
              }}
              disabled={preview}
              accessibilityRole="button"
              accessibilityLabel={tool.label}
              hitSlop={4}
              style={({ pressed }) => [
                styles.tool,
                { opacity: preview ? 0.35 : 1 },
                pressed && { backgroundColor: theme.surfaceMuted },
              ]}>
              <Icon name={tool.icon} size={18} color={theme.text} />
            </Pressable>
          ))}
          <View style={styles.flex} />
          <Pressable
            onPress={() => setPreview((p) => !p)}
            accessibilityRole="button"
            accessibilityState={{ selected: preview }}
            hitSlop={6}
            style={({ pressed }) => [styles.previewButton, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name={preview ? 'edit' : 'eye'} size={15} color={theme.brand} />
            <Text variant="smallStrong" color="brand">
              {preview ? 'Edit' : 'Preview'}
            </Text>
          </Pressable>
        </View>
        {preview ? (
          <Pressable
            onPress={() => setPreview(false)}
            accessibilityHint="Edits the text"
            style={styles.previewBody}>
            {value.trim() ? (
              <RichText source={value} />
            ) : (
              <Text color="textMuted">Nothing written yet.</Text>
            )}
          </Pressable>
        ) : (
          <TextInput
            ref={input}
            value={value}
            onChangeText={(next) => {
              const carried = continueList(latest.current, next, selection.current.start);
              if (carried) apply(carried);
              else change(next);
            }}
            selection={placed}
            onSelectionChange={(e) => {
              selection.current = e.nativeEvent.selection;
              if (placed) setPlaced(undefined);
            }}
            multiline
            placeholder={placeholder}
            placeholderTextColor={theme.textMuted}
            selectionColor={theme.brand}
            maxLength={maxLength}
            textAlignVertical="top"
            style={[styles.input, { color: theme.text }]}
          />
        )}
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: Spacing.one + 2 },
  box: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tool: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  input: {
    minHeight: 160,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0,
  },
  previewBody: { minHeight: 160, padding: Spacing.four },
});
