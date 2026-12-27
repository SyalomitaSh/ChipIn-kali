import { StyleSheet, View } from 'react-native';

import { Radius, Spacing, ThemeColors } from '@/constants/theme';

type TransactionStepProgressProps = {
  currentStep: 1 | 2 | 3 | 4;
  totalSteps?: number;
};

export default function TransactionStepProgress({
  currentStep,
  totalSteps = 4,
}: TransactionStepProgressProps) {
  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 1,
        max: totalSteps,
        now: currentStep,
      }}
    >
      {Array.from({ length: totalSteps }).map((_, index) => {
        const isActive = index < currentStep;
        return (
          <View
            key={index}
            style={[
              styles.segment,
              isActive ? styles.segmentActive : styles.segmentInactive,
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 18,
    paddingBottom: 14,
  },
  segment: {
    flex: 1,
    height: 3.5,
    borderRadius: Radius.pill,
  },
  segmentActive: {
    backgroundColor: ThemeColors.primary,
  },
  segmentInactive: {
    backgroundColor: '#C9D7E5',
  },
});
