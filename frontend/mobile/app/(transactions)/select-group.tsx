import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '@/components/ui/AppButton';
import {
  BrandGradient,
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import { ApiError } from '@/services/api';
import { getMyGroups, type MyGroupSummary } from '@/services/group.service';

const SCREEN_BG = '#EDF3F9';

function getGroupInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : 'G';
}

export default function SelectGroupForBillScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [groups, setGroups] = useState<MyGroupSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const fetchGroups = useCallback(
    async (mode: 'initial' | 'focus' | 'refresh') => {
      if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
      }

      setError(null);

      try {
        const response = await getMyGroups({ status: 'all' });
        const list = response.data?.groups ?? [];
        setGroups(list);
        hasLoadedOnceRef.current = true;

        // Clear selection if previously selected group no longer exists
        setSelectedGroupId((prev) =>
          prev && list.some((g) => g.id === prev) ? prev : null,
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/(auth)/login');
          return;
        }
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load your groups right now.',
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [router],
  );

  useFocusEffect(
    useCallback(() => {
      fetchGroups(hasLoadedOnceRef.current ? 'focus' : 'initial');
    }, [fetchGroups]),
  );

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? null;

  const handleContinueWithGroup = () => {
    if (!selectedGroup) return;

    router.push({
      pathname: '/(transactions)/new',
      params: {
        groupId: selectedGroup.id,
        groupName: selectedGroup.name,
      },
    });
  };

  // BL-10 AC #1: Group relation is optional (group_id may be null)
  const handleContinueWithoutGroup = () => {
    router.push({
      pathname: '/(transactions)/new',
    });
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Brand Gradient Header matching Figma BL-10 (1) */}
      <LinearGradient
        colors={BrandGradient.colors}
        locations={BrandGradient.locations}
        start={BrandGradient.start}
        end={BrandGradient.end}
        style={[styles.header, { paddingTop: insets.top + 16 }]}
      >
        <View style={styles.headerContent}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={ThemeColors.primaryDark}
            />
          </Pressable>

          <Text style={styles.headerTitle}>New Bill</Text>

          <View style={styles.headerSpacer} />
        </View>
      </LinearGradient>

      {/* Main Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => fetchGroups('refresh')}
            colors={[ThemeColors.primary]}
            tintColor={ThemeColors.primary}
          />
        }
      >
        <Text style={styles.sectionLabel}>Select group</Text>

        {isLoading && groups.length === 0 ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={ThemeColors.primary} />
            <Text style={styles.stateSubtitle}>Loading your groups...</Text>
          </View>
        ) : error && groups.length === 0 ? (
          <View style={styles.stateCard}>
            <View style={styles.errorIconCircle}>
              <Ionicons
                name="cloud-offline-outline"
                size={26}
                color={ThemeColors.danger}
              />
            </View>
            <Text style={styles.stateTitle}>Unable to load groups</Text>
            <Text style={styles.stateSubtitle}>{error}</Text>
            <AppButton
              title="Try Again"
              variant="outline"
              size="small"
              onPress={() => fetchGroups('initial')}
              style={styles.inlineButton}
            />
          </View>
        ) : groups.length === 0 ? (
          <View style={styles.stateCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name="people-outline"
                size={26}
                color={ThemeColors.primary}
              />
            </View>
            <Text style={styles.stateTitle}>No groups yet</Text>
            <Text style={styles.stateSubtitle}>
              Create a group to split bills with friends, or continue with a
              personal transaction below.
            </Text>
            <AppButton
              title="Create Group"
              variant="outline"
              size="small"
              onPress={() => router.push('/(groups)/create')}
              style={styles.inlineButton}
            />
          </View>
        ) : (
          <View style={styles.groupListCard}>
            {groups.map((group, index) => {
              const isSelected = selectedGroupId === group.id;
              const isLast = index === groups.length - 1;
              const memberLabel =
                group.total_members === 1
                  ? '1 member'
                  : `${group.total_members} members`;

              return (
                <Pressable
                  key={group.id}
                  onPress={() => setSelectedGroupId(group.id)}
                  style={({ pressed }) => [
                    styles.groupRow,
                    !isLast && styles.groupRowBorder,
                    isSelected && styles.groupRowSelected,
                    pressed && styles.groupRowPressed,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${group.name}, ${memberLabel}`}
                >
                  <View style={styles.groupAvatarCircle}>
                    <Text style={styles.groupAvatarInitial}>
                      {getGroupInitial(group.name)}
                    </Text>
                  </View>

                  <View style={styles.groupInfo}>
                    <Text style={styles.groupName} numberOfLines={1}>
                      {group.name}
                    </Text>
                    <Text style={styles.groupMembers} numberOfLines={1}>
                      {memberLabel}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.radioOuter,
                      isSelected && styles.radioOuterSelected,
                    ]}
                  >
                    {isSelected ? <View style={styles.radioInner} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Primary Continue CTA once a group is selected */}
        {groups.length > 0 ? (
          <AppButton
            title={
              selectedGroup
                ? `Continue with ${selectedGroup.name}`
                : 'Select a Group to Continue'
            }
            variant="primary"
            size="large"
            disabled={!selectedGroup}
            onPress={handleContinueWithGroup}
            style={styles.continueButton}
          />
        ) : null}

        {/* Optional no-group path (BL-10 AC #1: group_id may be null) */}
        <Pressable
          onPress={handleContinueWithoutGroup}
          style={({ pressed }) => [
            styles.skipGroupLink,
            pressed && styles.pressed,
          ]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Continue without a group"
        >
          <Ionicons
            name="person-outline"
            size={15}
            color={ThemeColors.primary}
          />
          <Text style={styles.skipGroupText}>
            Continue without a group (Personal bill)
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  header: {
    paddingBottom: 26,
    borderBottomLeftRadius: Radius.panel,
    borderBottomRightRadius: Radius.panel,
    elevation: 6,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  headerContent: {
    height: 54,
    paddingHorizontal: Spacing.screenHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: 12,
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 19,
    lineHeight: 25,
    color: ThemeColors.textOnPrimary,
  },
  headerSpacer: {
    width: 38,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 26,
  },
  sectionLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: ThemeColors.textPrimary,
    marginBottom: 12,
  },
  groupListCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 14,
    backgroundColor: ThemeColors.surface,
  },
  groupRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  groupRowSelected: {
    backgroundColor: ThemeColors.primarySoft,
  },
  groupRowPressed: {
    opacity: 0.85,
  },
  groupAvatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ThemeColors.primarySoft,
    borderWidth: 1.2,
    borderColor: ThemeColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupAvatarInitial: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    color: ThemeColors.primary,
  },
  groupInfo: {
    flex: 1,
    gap: 2,
  },
  groupName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: ThemeColors.textPrimary,
  },
  groupMembers: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
    color: ThemeColors.textSecondary,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.6,
    borderColor: '#9AAAB9',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ThemeColors.surface,
  },
  radioOuterSelected: {
    borderColor: ThemeColors.primary,
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: ThemeColors.primary,
  },
  continueButton: {
    marginTop: 22,
  },
  skipGroupLink: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
  },
  skipGroupText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.primary,
  },
  stateCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    paddingHorizontal: 22,
    paddingVertical: 30,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: ThemeColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  errorIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: ThemeColors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: ThemeColors.textPrimary,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  inlineButton: {
    marginTop: 8,
    width: 'auto',
    minWidth: 144,
    paddingHorizontal: 20,
  },
  pressed: {
    opacity: 0.78,
  },
});
