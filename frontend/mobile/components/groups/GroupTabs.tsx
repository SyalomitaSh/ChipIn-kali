import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';

export type GroupTabKey = 'status' | 'activity';

type GroupTabsProps = {
  activeTab: GroupTabKey;
  onChangeTab: (tab: GroupTabKey) => void;
};

const TABS: Array<{ key: GroupTabKey; label: string }> = [
  { key: 'status', label: 'Status' },
  { key: 'activity', label: 'Activity' },
];

export default function GroupTabs({
  activeTab,
  onChangeTab,
}: GroupTabsProps) {
  return (
    <View style={styles.track}>
      {TABS.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChangeTab(tab.key)}
            style={[styles.tab, isActive && styles.tabActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <Text
              style={[styles.tabText, isActive && styles.tabTextActive]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.pill,
    padding: 4,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {
    backgroundColor: ThemeColors.primary,
  },
  tabText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textSecondary,
  },
  tabTextActive: {
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.textOnPrimary,
  },
});
