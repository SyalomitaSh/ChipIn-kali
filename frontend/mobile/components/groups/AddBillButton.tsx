import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '@/components/ui/AppButton';
import { Spacing, ThemeColors } from '@/constants/theme';

type AddBillButtonProps = {
  onPress: () => void;
  disabled?: boolean;
};

export default function AddBillButton({
  onPress,
  disabled = false,
}: AddBillButtonProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: Math.max(insets.bottom, 16) },
      ]}
    >
      <AppButton
        title="Add a Bill"
        variant="primary"
        size="large"
        disabled={disabled}
        onPress={onPress}
        icon={
          <Ionicons
            name="add"
            size={19}
            color={ThemeColors.textOnPrimary}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 12,
    backgroundColor: ThemeColors.background,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
  },
});
