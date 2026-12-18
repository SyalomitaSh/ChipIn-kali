import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontFamilies, ThemeColors } from '@/constants/theme';

type GradientHeaderProps = {
  title: string;
  onBack?: () => void;
  rightSlot?: ReactNode;
  titleFontSize?: number;
};

export default function GradientHeader({
  title,
  onBack,
  rightSlot,
  titleFontSize = 18,
}: GradientHeaderProps) {
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      colors={[ThemeColors.gradientStart, ThemeColors.gradientEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[
        styles.container,
        { paddingTop: insets.top + 12 },
      ]}
    >
      <View style={styles.content}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.iconButtonPressed,
            ]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={ThemeColors.textPrimary}
            />
          </Pressable>
        ) : (
          <View style={styles.placeholder} />
        )}

        <Text
          style={[styles.title, { fontSize: titleFontSize }]}
          numberOfLines={1}
        >
          {title}
        </Text>

        {rightSlot ? (
          <View style={styles.rightContainer}>{rightSlot}</View>
        ) : (
          <View style={styles.placeholder} />
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 36,
  },
  content: {
    height: 56,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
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
  rightContainer: {
    minWidth: 38,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  placeholder: {
    width: 38,
  },
  title: {
    flex: 1,
    marginHorizontal: 12,
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    lineHeight: 24,
    color: ThemeColors.textPrimary,
  },
});
