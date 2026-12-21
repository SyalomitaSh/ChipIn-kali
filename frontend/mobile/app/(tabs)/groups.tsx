import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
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
import {
  getMyGroups,
  type GroupSettlementStatus,
  type GroupStatusFilter,
  type MyGroupSummary,
} from '@/services/group.service';
import { saveGroupJoinCodesFromList } from '@/services/invite.service';

const MAX_SEARCH_LENGTH = 100;
const SEARCH_DEBOUNCE_MS = 320;

type FilterTabItem = {
  key: GroupStatusFilter;
  label: string;
};

const FILTER_TABS: FilterTabItem[] = [
  { key: 'all', label: 'All groups' },
  { key: 'unsettled', label: 'Pending' },
  { key: 'settled', label: 'All Paid' },
];

function getGroupInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : 'G';
}

function getSettlementBadge(status: GroupSettlementStatus): {
  label: string;
  bgColor: string;
  textColor: string;
} {
  switch (status) {
    case 'unsettled':
      return {
        label: 'Pending',
        bgColor: '#DFEAEE',
        textColor: ThemeColors.pending,
      };
    case 'settled':
      return {
        label: 'All Paid',
        bgColor: '#D9F5E6',
        textColor: ThemeColors.successText,
      };
    case 'no_bills':
      return {
        label: 'No Bills',
        bgColor: '#E9F0F5',
        textColor: ThemeColors.textSecondary,
      };
  }
}

export default function GroupsListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<GroupStatusFilter>('all');

  const [groups, setGroups] = useState<MyGroupSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingUpdate, setIsFetchingUpdate] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  // Debounce search text to avoid flooding GET /api/groups while typing
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === '') {
      setDebouncedSearch('');
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchGroups = useCallback(
    async (
      query: { search: string; status: GroupStatusFilter },
      mode: 'initial' | 'update' | 'refresh',
    ) => {
      const currentRequestId = ++requestIdRef.current;

      if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
      } else {
        setIsFetchingUpdate(true);
      }

      setError(null);

      try {
        const response = await getMyGroups({
          ...(query.search ? { search: query.search } : {}),
          status: query.status,
        });

        if (currentRequestId !== requestIdRef.current) return;

        const nextGroups = response.data?.groups ?? [];
        setGroups(nextGroups);
        setTotalCount(response.data?.total ?? 0);
        saveGroupJoinCodesFromList(nextGroups);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        if (currentRequestId !== requestIdRef.current) return;

        if (err instanceof ApiError && err.status === 401) {
          router.replace('/(auth)/login');
          return;
        }

        const message =
          err instanceof ApiError
            ? err.message
            : 'Unable to load your groups right now.';
        setError(message);
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
          setIsFetchingUpdate(false);
          setIsRefreshing(false);
        }
      }
    },
    [router],
  );

  // Re-fetch when screen focuses (e.g., returning from Create Group) or when search/status changes
  useFocusEffect(
    useCallback(() => {
      fetchGroups(
        { search: debouncedSearch, status: statusFilter },
        hasLoadedOnceRef.current ? 'update' : 'initial',
      );
    }, [debouncedSearch, statusFilter, fetchGroups]),
  );

  const handleSubmitSearch = () => {
    const trimmed = searchInput.trim();
    if (trimmed !== debouncedSearch) {
      setDebouncedSearch(trimmed);
    } else {
      fetchGroups({ search: trimmed, status: statusFilter }, 'update');
    }
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('all');
  };

  const handlePressGroup = (group: MyGroupSummary) => {
    router.push({
      pathname: '/(groups)/[groupId]',
      params: {
        groupId: group.id,
        name: group.name,
        ...(group.join_code ? { joinCode: group.join_code } : {}),
      },
    });
  };

  const isFiltered = debouncedSearch.length > 0 || statusFilter !== 'all';

  const renderGroupItem = ({ item }: { item: MyGroupSummary }) => {
    const memberLabel =
      item.total_members === 1
        ? '1 member'
        : `${item.total_members} members`;
    const billLabel =
      item.total_bills === 1 ? '1 bill' : `${item.total_bills} bills`;
    const badge = getSettlementBadge(item.settlement_status);

    return (
      <Pressable
        onPress={() => handlePressGroup(item)}
        style={({ pressed }) => [
          styles.groupCard,
          pressed && styles.groupCardPressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${memberLabel}, ${billLabel}`}
      >
        <View style={styles.initialCircle}>
          <Text style={styles.initialText}>
            {getGroupInitial(item.name)}
          </Text>
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.groupName} numberOfLines={1}>
            {item.name}
          </Text>

          <Text style={styles.groupMeta} numberOfLines={1}>
            {memberLabel} · {billLabel}
          </Text>

          <View style={styles.cardTagRow}>
            <View
              style={[styles.statusPill, { backgroundColor: badge.bgColor }]}
            >
              <Text style={[styles.statusPillText, { color: badge.textColor }]}>
                {badge.label}
              </Text>
            </View>
          </View>
        </View>

        <Ionicons
          name="chevron-forward"
          size={19}
          color={ThemeColors.primary}
        />
      </Pressable>
    );
  };

  const renderEmptyComponent = () => {
    if (isLoading) {
      return (
        <View style={styles.stateContainer}>
          <ActivityIndicator size="large" color={ThemeColors.primary} />
          <Text style={styles.stateSubtitle}>Loading your groups...</Text>
        </View>
      );
    }

    if (error && groups.length === 0) {
      return (
        <View style={styles.stateContainer}>
          <View style={styles.stateIconCircleError}>
            <Ionicons
              name="cloud-offline-outline"
              size={28}
              color={ThemeColors.danger}
            />
          </View>
          <Text style={styles.stateTitle}>Unable to load groups</Text>
          <Text style={styles.stateSubtitle}>{error}</Text>
          <AppButton
            title="Try Again"
            variant="outline"
            size="small"
            onPress={() =>
              fetchGroups(
                { search: debouncedSearch, status: statusFilter },
                'initial',
              )
            }
            style={styles.stateActionButton}
          />
        </View>
      );
    }

    if (isFiltered) {
      return (
        <View style={styles.stateContainer}>
          <View style={styles.stateIconCircle}>
            <Ionicons
              name="search-outline"
              size={26}
              color={ThemeColors.primary}
            />
          </View>
          <Text style={styles.stateTitle}>No matching groups</Text>
          <Text style={styles.stateSubtitle}>
            {debouncedSearch
              ? `No groups matched "${debouncedSearch}" in this filter.`
              : 'No groups found for the selected status.'}
          </Text>
          <AppButton
            title="Reset Filters"
            variant="secondary"
            size="small"
            onPress={handleResetFilters}
            style={styles.stateActionButton}
          />
        </View>
      );
    }

    return (
      <View style={styles.stateContainer}>
        <View style={styles.stateIconCircle}>
          <Ionicons
            name="people-outline"
            size={28}
            color={ThemeColors.primary}
          />
        </View>
        <Text style={styles.stateTitle}>No groups yet</Text>
        <Text style={styles.stateSubtitle}>
          Create a new group or join one with an invite code to start splitting
          bills together.
        </Text>
        <View style={styles.emptyActionsRow}>
          <AppButton
            title="Create Group"
            variant="primary"
            size="small"
            onPress={() => router.push('/(groups)/create')}
            style={styles.stateActionButton}
          />
          <AppButton
            title="Join with Code"
            variant="outline"
            size="small"
            onPress={() => router.push('/join')}
            style={styles.stateActionButton}
          />
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {/* HEADER WITH GRADIENT & SEARCH */}
      <LinearGradient
        colors={BrandGradient.colors}
        locations={BrandGradient.locations}
        start={BrandGradient.start}
        end={BrandGradient.end}
        style={[
          styles.headerBackground,
          { paddingTop: insets.top + 28 },
        ]}
      >
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={() => router.navigate('/(tabs)')}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.circleButtonPressed,
            ]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={ThemeColors.primaryDark}
            />
          </Pressable>

          <View style={styles.headerTitleBlock}>
            <Text style={styles.headerTitle}>Your Groups</Text>
            <Text style={styles.headerSubtitle}>
              Every shared plan, all in one place.
            </Text>
          </View>

          <Pressable
            onPress={() => router.push('/(groups)/create')}
            style={({ pressed }) => [
              styles.addButton,
              pressed && styles.circleButtonPressed,
            ]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Create new group"
          >
            <Ionicons name="add" size={24} color={ThemeColors.primary} />
          </Pressable>
        </View>

        {/* Search bar */}
        <View style={styles.searchContainer}>
          <Ionicons
            name="search-outline"
            size={19}
            color={ThemeColors.textSecondary}
          />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmitEditing={handleSubmitSearch}
            placeholder="Search groups"
            placeholderTextColor={ThemeColors.textMuted}
            style={styles.searchInput}
            maxLength={MAX_SEARCH_LENGTH}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchInput.length > 0 ? (
            <Pressable
              onPress={() => {
                setSearchInput('');
                setDebouncedSearch('');
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={ThemeColors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </LinearGradient>

      {/* ROUNDED CONTENT PANEL */}
      <View style={styles.contentPanel}>
        {/* Filter segmented tabs (All groups | Pending | All Paid) */}
        <View style={styles.filterTrack}>
          {FILTER_TABS.map((tab) => {
            const isActive = statusFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setStatusFilter(tab.key)}
                style={[
                  styles.filterTab,
                  isActive && styles.filterTabActive,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    isActive && styles.filterTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Result count, background loading indicator, & quick Join with code action */}
        {!isLoading && (groups.length > 0 || isFetchingUpdate) ? (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryText}>
              {totalCount} {totalCount === 1 ? 'group' : 'groups'}
              {debouncedSearch ? ` for "${debouncedSearch}"` : ''}
            </Text>

            <View style={styles.summaryActions}>
              {isFetchingUpdate ? (
                <ActivityIndicator size="small" color={ThemeColors.primary} />
              ) : null}

              <Pressable
                onPress={() => router.push('/join')}
                style={({ pressed }) => [
                  styles.joinCodeChip,
                  pressed && styles.circleButtonPressed,
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Join group with invite code"
              >
                <Ionicons
                  name="enter-outline"
                  size={14}
                  color={ThemeColors.primary}
                />
                <Text style={styles.joinCodeChipText}>Join with code</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Non-blocking error banner when previous list is still visible */}
        {error && groups.length > 0 ? (
          <Pressable
            style={styles.inlineWarning}
            onPress={() =>
              fetchGroups(
                { search: debouncedSearch, status: statusFilter },
                'update',
              )
            }
          >
            <Ionicons
              name="alert-circle-outline"
              size={16}
              color={ThemeColors.danger}
            />
            <Text style={styles.inlineWarningText} numberOfLines={1}>
              {error} Tap to retry.
            </Text>
          </Pressable>
        ) : null}

        {/* Group list */}
        <FlatList
          data={groups}
          keyExtractor={(item) => item.id}
          renderItem={renderGroupItem}
          ListEmptyComponent={renderEmptyComponent}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() =>
                fetchGroups(
                  { search: debouncedSearch, status: statusFilter },
                  'refresh',
                )
              }
              colors={[ThemeColors.primary]}
              tintColor={ThemeColors.primary}
            />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ThemeColors.background,
  },

  // Header
  headerBackground: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingBottom: 46,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleBlock: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 23,
    lineHeight: 29,
    color: ThemeColors.textOnPrimary,
  },
  headerSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.84)',
    marginTop: 2,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  circleButtonPressed: {
    opacity: 0.78,
  },

  // Search Bar
  searchContainer: {
    marginTop: 20,
    minHeight: 46,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.surface,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    elevation: 2,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    color: ThemeColors.textPrimary,
    paddingVertical: 10,
  },

  // Main Panel
  contentPanel: {
    flex: 1,
    marginTop: -24,
    backgroundColor: ThemeColors.background,
    borderTopLeftRadius: Radius.panel,
    borderTopRightRadius: Radius.panel,
    overflow: 'hidden',
    paddingTop: 18,
  },

  // Segmented Filter Tabs
  filterTrack: {
    flexDirection: 'row',
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.pill,
    padding: 4,
    marginHorizontal: Spacing.screenHorizontal,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
  },
  filterTab: {
    flex: 1,
    minHeight: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  filterTabActive: {
    backgroundColor: ThemeColors.primary,
  },
  filterTabText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textSecondary,
  },
  filterTabTextActive: {
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.textOnPrimary,
  },

  // Summary & Inline Warning
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.screenHorizontal + 2,
    marginBottom: 10,
    minHeight: 20,
  },
  summaryText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textSecondary,
  },
  summaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  joinCodeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primarySoft,
    borderWidth: 1,
    borderColor: ThemeColors.border,
  },
  joinCodeChipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: ThemeColors.primary,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
  inlineWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: Spacing.screenHorizontal,
    marginBottom: 10,
    backgroundColor: ThemeColors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  inlineWarningText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.danger,
  },

  // Group Cards List
  listContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 2,
    paddingBottom: 56,
    flexGrow: 1,
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  groupCardPressed: {
    opacity: 0.82,
  },
  initialCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    color: ThemeColors.textOnPrimary,
  },
  cardBody: {
    flex: 1,
  },
  groupName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: ThemeColors.textPrimary,
  },
  groupMeta: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    marginTop: 2,
  },
  cardTagRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  statusPillText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
  },

  // Empty / Loading / Error States
  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
    gap: 8,
  },
  stateIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ThemeColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateIconCircleError: {
    width: 56,
    height: 56,
    borderRadius: 28,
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
    fontSize: 13,
    lineHeight: 19,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  stateActionButton: {
    marginTop: 8,
    width: 'auto',
    minWidth: 148,
    paddingHorizontal: 22,
  },
});
