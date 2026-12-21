import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUser } from '@/lib/auth';

/**
 * How each check works and what happens to the documents (D-46), from the Verification screen's
 * "How we verify" link. The words follow D-03, D-08, D-25 and D-80: change them with those.
 */
export default function HowWeVerifyScreen() {
  const user = useUser();
  // The ID check is described only while it's on (D-29), as on the Verification screen.
  const showIdentity = user.features.idCheck || user.verification.identity !== 'not_started';

  return (
    <Screen>
      <Text variant="hero" style={styles.title}>
        How we verify
      </Text>

      {showIdentity && user.features.idCheckMethod === 'manual' ? (
        <Section icon="identity" title="Identity">
          <Point>A photo of your driver licence, passport or photo card, and a selfie holding it.</Point>
          <Point>
            Our team checks the name matches your profile, the selfie matches the ID’s photo, it
            hasn’t expired and you’re 16 or older.
          </Point>
          <Point>Only our team sees the photos. Both are deleted once we’ve decided.</Point>
          <Point>
            We keep the result and a verification ID. Never your document number or birth date:
            cover the number with a finger if you like.
          </Point>
        </Section>
      ) : showIdentity ? (
        <Section icon="identity" title="Identity">
          <Point>A photo of your driver licence or passport, and a selfie.</Point>
          <Point>
            Vericheck checks the document is real, matches your selfie and your name, and that
            you’re 18 or over.
          </Point>
          <Point>The photos go to Vericheck, never to us, and are deleted after the check.</Point>
          <Point>
            We keep the result, a verification ID, and the name, type, country and expiry on the
            document. Never its number or your birth date.
          </Point>
          <Point>
            Vericheck keeps a face template (numbers, not a picture) for 2 years at most, or until
            you delete your account.
          </Point>
        </Section>
      ) : null}

      <Section icon="rightToWork" title="Right to work">
        <Point>Citizen, permanent resident or visa: our team checks it.</Point>
        <Point>On a visa, you email your visa details to us from the myVEVO app.</Point>
        <Point>We never ask for your visa or passport number.</Point>
        <Point>The email is deleted once we’ve decided.</Point>
      </Section>

      <Section icon="qualification" title="Qualifications">
        <Point>Send a photo or PDF of each certificate.</Point>
        <Point>We check it against your profile.</Point>
        <Point>The certificate is deleted once we’ve decided.</Point>
      </Section>

      <View style={styles.tiles}>
        <Tile tone="tileTeal" icon="shield" title="What salons see">
          Your score, each check you’ve passed and its verification ID. Never your documents.
        </Tile>
        <Tile tone="tileRose" icon="check" title="Always">
          Documents not reviewed within 30 days are deleted. We never judge you on nationality, name
          or birthplace.
        </Tile>
      </View>
    </Screen>
  );
}

/** One check: a small label with its icon, then what it involves. */
function Section({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.label}>
        <Icon name={icon} size={16} color={theme.textMuted} />
        <Text variant="overline" color="textMuted">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** One short point, with a dot. */
function Point({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.point}>
      <View style={[styles.dot, { backgroundColor: theme.textMuted }]} />
      <Text variant="small" style={styles.flex}>
        {children}
      </Text>
    </View>
  );
}

/** The style guide's soft tiles, for the two things to remember. */
function Tile({
  tone,
  icon,
  title,
  children,
}: {
  tone: ThemeColor;
  icon: IconName;
  title: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: theme[tone] }]}>
      <View style={styles.label}>
        <Icon name={icon} size={16} color={theme.text} />
        <Text variant="smallStrong">{title}</Text>
      </View>
      <Text variant="small" color="textSecondary">
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { marginBottom: Spacing.two },
  section: { gap: Spacing.two, marginTop: Spacing.two },
  label: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  point: { flexDirection: 'row', gap: Spacing.three },
  // Centred on the first line (small's line height is 20).
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  tiles: { gap: Spacing.three, marginTop: Spacing.three },
  tile: { borderRadius: Radius.lg, padding: Spacing.four, gap: Spacing.two },
});
