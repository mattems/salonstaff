import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { MenuGroup, MenuRow } from '@/components/menu';
import { Pill } from '@/components/pill';
import { Screen } from '@/components/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSalons } from '@/lib/salons';

/**
 * Your businesses (D-76), for someone on more than one: the Salon, Hiring and Messages tabs show
 * the one you're working in. Each says its unread messages; a notification opens in its own
 * business by itself, so this is for going looking. Another business starts by adding a salon.
 */
export default function BusinessesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { businesses, business, switchBusiness } = useSalons();

  return (
    <Screen>
      <MenuGroup footer="Each business has its own salons, team and billing.">
        {businesses.map((b) => (
          <MenuRow
            key={b.id}
            title={b.name}
            subtitle={b.role === 'owner' ? 'Owner' : 'Manager'}
            right={
              <View style={styles.right}>
                {b.unread > 0 ? <Pill label={`${b.unread} unread`} tone="brand" /> : null}
                <Icon
                  name="check"
                  size={16}
                  color={b.id === business?.id ? theme.brand : 'transparent'}
                />
              </View>
            }
            onPress={() => {
              switchBusiness(b.id);
              router.back();
            }}
          />
        ))}
      </MenuGroup>
      <MenuGroup>
        <MenuRow
          icon="add"
          title="Start a new business"
          subtitle="Add or claim a salon, with its own team and billing"
          onPress={() => router.push({ pathname: '/salon-setup', params: { business: 'new' } })}
        />
      </MenuGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
