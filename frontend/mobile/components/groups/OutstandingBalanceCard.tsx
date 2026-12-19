import { StyleSheet, Text, View } from 'react-native';

import AppButton from '@/components/ui/AppButton';
import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';

type OutstandingBalanceCardProps = {
  balance: number;
  onSettleUp: () => void;
};

export default function OutstandingBalanceCard({
  balance,
  onSettleUp,
}: OutstandingBalanceCardProps) {
  const formattedBalance = `Rp${balance.toLocaleString('id-ID')}`;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Your outstanding balance</Text>

      <Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>
        {formattedBalance}
      </Text>

      <AppButton
        title="Settle Up"
        variant="primary"
        size="medium"
        onPress={onSettleUp}
        style={styles.settleButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    padding: 16,
    width: '100%',
    elevation: 2,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  label: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.textSecondary,
  },
  balance: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 32,
    color: ThemeColors.primary,
    marginTop: 4,
    marginBottom: 14,
  },
  settleButton: {
    minHeight: 44,
    marginBottom: 0,
  },
});
