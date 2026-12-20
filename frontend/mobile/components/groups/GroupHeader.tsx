import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import GradientHeader from '@/components/ui/GradientHeader';
import { ThemeColors } from '@/constants/theme';

type GroupHeaderProps = {
  groupName: string;
  onBack: () => void;
  onSettings: () => void;
};

export default function GroupHeader({
  groupName,
  onBack,
  onSettings,
}: GroupHeaderProps) {
  return (
    <GradientHeader
      title={groupName}
      onBack={onBack}
      titleFontSize={18}
      rightSlot={
        <Pressable
          onPress={onSettings}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.iconButtonPressed,
          ]}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Group settings"
        >
          <Ionicons
            name="settings-outline"
            size={19}
            color={ThemeColors.textPrimary}
          />
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: ThemeColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    opacity: 0.75,
  },
});
