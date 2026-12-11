import { parseRichText, type RichLine } from '@salonstaff/shared';
import { Fragment } from 'react';
import { type StyleProp, StyleSheet, type TextStyle, View } from 'react-native';

import { Text } from '@/components/text';
import { Spacing } from '@/constants/theme';

function Line({ line }: { line: RichLine }) {
  return line.map((span, i) => (
    <Text
      // Spans never move.
      key={i}
      style={[span.bold && styles.bold, span.italic && styles.italic]}>
      {span.text}
    </Text>
  ));
}

/**
 * A job ad's formatted text (D-54): paragraphs, bold, italic, bulleted and numbered lists. Read
 * by the shared parser, so nothing else in the text does anything.
 */
export function RichText({ source, style }: { source: string; style?: StyleProp<TextStyle> }) {
  return (
    <View style={styles.blocks}>
      {parseRichText(source).map((block, i) => {
        if (block.type === 'paragraph') {
          return (
            <Text key={i} color="textSecondary" style={style} selectable>
              {block.lines.map((line, j) => (
                <Fragment key={j}>
                  {j > 0 ? '\n' : null}
                  <Line line={line} />
                </Fragment>
              ))}
            </Text>
          );
        }
        return (
          <View key={i} style={styles.list}>
            {block.items.map((item, j) => (
              <View key={j} style={styles.item}>
                <Text color="textSecondary" style={[style, styles.marker]}>
                  {block.type === 'bullets' ? '•' : `${j + 1}.`}
                </Text>
                <Text color="textSecondary" style={[style, styles.flex]} selectable>
                  <Line line={item} />
                </Text>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  blocks: { gap: Spacing.three },
  list: { gap: Spacing.one },
  item: { flexDirection: 'row', gap: Spacing.two },
  marker: { minWidth: 18 },
  bold: { fontWeight: '600' },
  italic: { fontStyle: 'italic' },
});
