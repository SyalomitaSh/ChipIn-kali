import { StyleSheet, Text, View } from 'react-native';

import {
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';

export default function BalanceCard() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Your total outstanding balance</Text>

      <Text style={styles.totalBalance} numberOfLines={1} adjustsFontSizeToFit>
        Rp324.000
      </Text>

      <View style={styles.divider} />

      <View style={styles.balanceDetails}>
        <View style={styles.balanceItem}>
          <Text style={styles.label}>You owe</Text>
          <Text style={styles.amount} numberOfLines={1}>
            Rp173.000
          </Text>
        </View>

        <View style={styles.verticalDivider} />

        <View style={styles.balanceItem}>
          <Text style={styles.label}>You're owed</Text>
          <Text style={styles.amount} numberOfLines={1}>
            Rp497.000
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: ThemeColors.surface,
    marginHorizontal: Spacing.screenHorizontal,
    marginTop: 18,
    padding: 16,
    borderRadius: Radius.lg,
    elevation: 2,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  title: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.textHeading,
  },
  totalBalance: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 30,
    color: ThemeColors.textDark,
    marginTop: 6,
  },
  divider: {
    height: 1,
    backgroundColor: ThemeColors.dividerDark,
    marginVertical: 12,
  },
  balanceDetails: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  balanceItem: {
    flex: 1,
    gap: 3,
  },
  label: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textSecondary,
  },
  amount: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
    color: ThemeColors.textDark,
  },
  verticalDivider: {
    width: 1,
    height: 32,
    backgroundColor: ThemeColors.dividerVertical,
    marginHorizontal: 14,
  },
});
