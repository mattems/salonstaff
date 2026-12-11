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
 * "How we verify documents" link. The words follow D-03, D-08 and D-25: change them with those.
 */
export default function HowWeVerifyScreen() {
  const user = useUser();
  // The ID check is described only while it's on (D-29), as on the Verification screen.
  const showIdentity = user.features.idCheck || user.verification.identity !== 'not_started';

  return (
    <Screen>
      <View style={styles.intro}>
        <Text variant="hero">How we verify</Text>
        <Text color="textSecondary">
          Verification shows salons you are who you say you are, that you can work in Australia and
          that you hold the qualifications on your profile. Here’s what each check involves and what
          happens to your documents.
        </Text>
      </View>

      {showIdentity ? (
        <Section icon="identity" title="Identity">
          <Para>
            You take a photo of your driver licence or passport and a short selfie in the app.
            Vericheck, our identity partner, checks the document is genuine, the selfie matches it,
            you’re 18 or over and the name matches your profile.
          </Para>
          <Para>
            The photos go to Vericheck, never to Salon Staff, and Vericheck deletes them once the
            check ends. We keep a verification ID, the date,
            the result and Vericheck’s signed record of it: the name on the document, that you’re
            over 18, and the document’s type, country and expiry. Never its number or your birth
            date.
          </Para>
          <Para>
            Vericheck keeps a face template (numbers describing your face, not a picture) so a
            later check needs only a selfie. It’s deleted when you delete your account, and after 2
            years at most.
          </Para>
        </Section>
      ) : null}

      <Section icon="rightToWork" title="Right to work">
        <Para>
          Tell us whether you’re an Australian citizen, a permanent resident or on a visa, and our
          team checks it. On a visa, you give your visa grant number and passport country, and we
          check your work conditions in VEVO, the Australian Government’s visa check.
        </Para>
        <Para>
          Your grant number and passport country are deleted as soon as we’ve decided. We keep only
          which one you are and how it was checked.
        </Para>
      </Section>

      <Section icon="qualification" title="Qualifications">
        <Para>
          Send a photo or PDF of each certificate. Our team checks it against the qualification,
          institution and year on your profile.
        </Para>
        <Para>
          The certificate is stored privately only until we’ve decided, then deleted. We keep the
          qualification, the result and a verification ID.
        </Para>
      </Section>

      <View style={styles.tiles}>
        <Tile tone="tileSage" icon="shield" title="What salons see">
          A badge for each check you’ve passed and its verification ID (like SSV-KEJ5-8UC5). Never
          your documents, photos or visa details.
        </Tile>
        <Tile tone="tileRose" icon="check" title="Always">
          Documents nobody has reviewed within 30 days are deleted. We never judge you on your
          nationality, your name or where you were born: only on being in Australia and able to
          work here.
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

function Para({ children }: { children: ReactNode }) {
  return <Text style={styles.para}>{children}</Text>;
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
  intro: { gap: Spacing.three, marginBottom: Spacing.two },
  section: { gap: Spacing.two, marginTop: Spacing.two },
  label: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  para: { fontSize: 15, lineHeight: 22 },
  tiles: { gap: Spacing.three, marginTop: Spacing.three },
  tile: { borderRadius: Radius.lg, padding: Spacing.four, gap: Spacing.two },
});
