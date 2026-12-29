import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AssignItemMembersModal, {
  type AssignableMemberOption,
} from '@/components/transactions/AssignItemMembersModal';
import TransactionStepProgress from '@/components/transactions/TransactionStepProgress';
import MemberAvatar from '@/components/ui/MemberAvatar';
import {
  BrandGradient,
  FontFamilies,
  FontSizes,
  Radius,
  Spacing,
  ThemeColors,
  Typography,
} from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/api';
import {
  getGroupMembers,
  type GroupMemberItem,
} from '@/services/group.service';
import {
  calculateMemberItemAccumulations,
  isEqualSplit,
} from '@/services/splitCalculator';
import {
  formatRupiahAmount,
  getLocalTransactionDraft,
  saveLocalTransactionItems,
  type ItemAssignment,
  type TransactionItemRecord,
} from '@/services/transaction.service';

const SCREEN_BG = '#EDF3F9';
const WARNING_ORANGE = '#DC7612';
const DISABLED_CTA_BG = '#AAB5C1';

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function getMemberDisplayName(member: GroupMemberItem): string {
  if (member.full_name?.trim()) return member.full_name.trim();
  if (member.username?.trim()) return member.username.trim();
  return 'Member';
}

function getShortFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return 'Member';
  return trimmed.split(/\s+/)[0];
}

export default function AssignItemsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const params = useLocalSearchParams<{
    transactionId?: string | string[];
    groupId?: string | string[];
    groupName?: string | string[];
    title?: string | string[];
    date?: string | string[];
    paidByUserId?: string | string[];
    paidByName?: string | string[];
  }>();

  const transactionId = getFirstParam(params.transactionId).trim();

  const initialDraft = useMemo(
    () => (transactionId ? getLocalTransactionDraft(transactionId) : null),
    [transactionId],
  );

  const groupId =
    getFirstParam(params.groupId).trim() || initialDraft?.group_id || null;
  const groupName =
    getFirstParam(params.groupName).trim() || initialDraft?.group_name || null;
  const transactionTitle =
    getFirstParam(params.title).trim() || initialDraft?.title || 'Transaction';
  const transactionDate =
    getFirstParam(params.date).trim() || initialDraft?.date || undefined;
  const paidByUserId =
    getFirstParam(params.paidByUserId).trim() || initialDraft?.paid_by || '';
  const paidByName =
    getFirstParam(params.paidByName).trim() ||
    initialDraft?.paid_by_name ||
    null;

  const [items, setItems] = useState<TransactionItemRecord[]>(
    () => initialDraft?.items ?? [],
  );
  const [groupMembers, setGroupMembers] = useState<GroupMemberItem[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState<boolean>(
    Boolean(groupId),
  );
  const [membersError, setMembersError] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState<boolean>(true);

  // Refresh items whenever returning from Step 1 (Add/Check Items)
  useFocusEffect(
    useCallback(() => {
      if (!transactionId) return;
      const latest = getLocalTransactionDraft(transactionId);
      if (latest) {
        setItems(latest.items);
      }
    }, [transactionId]),
  );

  const loadGroupMembers = useCallback(async () => {
    if (!groupId) {
      setIsLoadingMembers(false);
      return;
    }

    setIsLoadingMembers(true);
    setMembersError(null);

    try {
      const response = await getGroupMembers(groupId);
      setGroupMembers(response.data?.members ?? []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/(auth)/login');
        return;
      }

      setMembersError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load group members right now.',
      );
    } finally {
      setIsLoadingMembers(false);
    }
  }, [groupId, router]);

  useEffect(() => {
    if (groupId) {
      loadGroupMembers();
    }
  }, [groupId, loadGroupMembers]);

  // BL-09 AC #3: Only active members of the linked group appear as choices
  // (or current user alone for optional personal bill where group_id is null)
  const assignableMembers: AssignableMemberOption[] = useMemo(() => {
    if (groupId) {
      return groupMembers
        .filter((m) => m.status === 'active')
        .map((member) => ({
          userId: member.user_id,
          name: getMemberDisplayName(member),
          username: member.username,
          avatarUrl: member.avatar_url,
          isCurrentUser: Boolean(user?.id && member.user_id === user.id),
        }));
    }

    if (!user) return [];
    return [
      {
        userId: user.id,
        name: user.full_name?.trim() || user.username || 'You',
        username: user.username ?? null,
        avatarUrl: user.avatar_url ?? null,
        isCurrentUser: true,
      },
    ];
  }, [groupId, groupMembers, user]);

  const memberMap = useMemo(() => {
    const map = new Map<string, AssignableMemberOption>();
    for (const member of assignableMembers) {
      map.set(member.userId, member);
    }
    return map;
  }, [assignableMembers]);

  // Ensure stale non-group assignments are filtered out once member list is loaded
  useEffect(() => {
    if (assignableMembers.length === 0) return;

    const validIds = new Set(assignableMembers.map((m) => m.userId));
    setItems((prev) => {
      let changed = false;
      const cleaned = prev.map((item) => {
        const filtered = item.assignments.filter((a) =>
          validIds.has(a.user_id),
        );
        if (filtered.length !== item.assignments.length) {
          changed = true;
          return { ...item, assignments: filtered };
        }
        return item;
      });
      return changed ? cleaned : prev;
    });
  }, [assignableMembers]);

  const activeItem = useMemo(
    () => items.find((item) => item.id === activeItemId) ?? null,
    [items, activeItemId],
  );

  const unassignedCount = useMemo(
    () => items.filter((item) => item.assignments.length === 0).length,
    [items],
  );

  // BL-12 AC #2, #3, #4: Live per-member accumulated subtotal across all assigned/shared items
  const accumulationSummary = useMemo(
    () =>
      calculateMemberItemAccumulations(
        items,
        assignableMembers.map((m) => m.userId),
      ),
    [items, assignableMembers],
  );

  const canContinue = items.length > 0 && unassignedCount === 0;

  const persistItems = useCallback(
    (nextItems: TransactionItemRecord[]) => {
      if (!transactionId) return;
      saveLocalTransactionItems(transactionId, nextItems, {
        groupId,
        groupName,
        title: transactionTitle,
        date: transactionDate,
        paidBy: paidByUserId,
        paidByName,
      });
    },
    [
      transactionId,
      groupId,
      groupName,
      transactionTitle,
      transactionDate,
      paidByUserId,
      paidByName,
    ],
  );

  const handleSaveItemAssignment = (
    itemId: string,
    nextRawAssignments: ItemAssignment[],
  ) => {
    const validIds = new Set(assignableMembers.map((m) => m.userId));
    const cleanedAssignments = nextRawAssignments
      .filter((a) => validIds.has(a.user_id))
      .map((a) => ({
        user_id: a.user_id,
        share_portion: Math.max(1, Math.round(a.share_portion)),
      }));

    setItems((prev) => {
      const nextItems = prev.map((item) =>
        item.id === itemId ? { ...item, assignments: cleanedAssignments } : item,
      );
      persistItems(nextItems);
      return nextItems;
    });

    setActiveItemId(null);
  };

  const handleContinue = () => {
    // BL-09 AC #2: Cannot finalize until every item has at least 1 assigned owner
    if (items.length === 0) {
      Alert.alert(
        'No Items Found',
        'Go back and add at least one item before assigning members.',
      );
      return;
    }

    if (unassignedCount > 0) {
      Alert.alert(
        'Unassigned Items Remaining',
        `${unassignedCount} ${unassignedCount === 1 ? 'item still needs' : 'items still need'} an owner. Tap any item marked "Not Assigned" to choose who ordered it.`,
      );
      return;
    }

    persistItems(items);

    const breakdownLines = accumulationSummary.members
      .map((entry) => {
        const member = memberMap.get(entry.userId);
        const label = member
          ? member.isCurrentUser
            ? `${member.name} (You)`
            : member.name
          : 'Member';
        return `• ${label}: Rp ${formatRupiahAmount(entry.itemSubtotal)}`;
      })
      .join('\n');

    Alert.alert(
      'Split Assignments Saved',
      `${breakdownLines}\n\nTotal: Rp ${formatRupiahAmount(accumulationSummary.totalAssignedSubtotal)}\n\nNext step (BL-13/14 Additional Charges & BL-16 Bill Summary) will connect directly here.`,
    );
  };

  // Formats the row subtitle matching Figma BL-12:
  // - Single member: "Geva (You)" or "Jibral"
  // - All members equally: "Split equally · Everyone"
  // - Subset equally: "Split equally · Jibral, Kevin, Kenshin"
  // - Custom portion: "Split by portion · Jibral (2×), Kevin (1×)"
  const formatAssignmentSubtitle = (item: TransactionItemRecord): string => {
    const resolvedEntries = item.assignments
      .map((assignment) => {
        const member = memberMap.get(assignment.user_id);
        return member ? { assignment, member } : null;
      })
      .filter(
        (
          entry,
        ): entry is {
          assignment: ItemAssignment;
          member: AssignableMemberOption;
        } => Boolean(entry),
      );

    if (resolvedEntries.length === 0) {
      return `${item.assignments.length} assigned`;
    }

    if (resolvedEntries.length === 1) {
      const only = resolvedEntries[0].member;
      return only.isCurrentUser ? `${only.name} (You)` : only.name;
    }

    const equal = isEqualSplit(item.assignments);

    if (equal) {
      if (
        assignableMembers.length > 1 &&
        resolvedEntries.length === assignableMembers.length
      ) {
        return 'Split equally · Everyone';
      }

      const names = resolvedEntries
        .map(({ member }) => getShortFirstName(member.name))
        .join(', ');
      return `Split equally · ${names}`;
    }

    const portionSummary = resolvedEntries
      .map(
        ({ member, assignment }) =>
          `${getShortFirstName(member.name)} (${assignment.share_portion}×)`,
      )
      .join(', ');
    return `Split by portion · ${portionSummary}`;
  };

  const headerContextLabel = groupName
    ? `${transactionTitle} · ${groupName}`
    : `${transactionTitle} · Personal bill`;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Brand Gradient Header matching Figma BL-09 & BL-12 */}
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

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Assign Items</Text>
            <View style={styles.contextPill}>
              <Text style={styles.contextPillText} numberOfLines={1}>
                {headerContextLabel}
              </Text>
            </View>
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </LinearGradient>

      {/* 4-Step Wizard Progress Bar (Steps 1 & 2 active) */}
      <TransactionStepProgress currentStep={2} />

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Non-blocking warning if group members failed to load */}
        {membersError && assignableMembers.length === 0 ? (
          <Pressable
            onPress={loadGroupMembers}
            style={({ pressed }) => [
              styles.membersErrorBanner,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Ionicons
              name="alert-circle-outline"
              size={16}
              color={ThemeColors.danger}
            />
            <Text style={styles.membersErrorText} numberOfLines={2}>
              {membersError} Tap to retry loading group members.
            </Text>
          </Pressable>
        ) : null}

        {/* Items Card matching Figma BL-09 (1) & BL-12 */}
        <View style={styles.itemsCard}>
          {items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons
                name="receipt-outline"
                size={26}
                color={ThemeColors.textMuted}
              />
              <Text style={styles.emptyTitle}>No items to assign</Text>
              <Text style={styles.emptySubtitle}>
                Return to the previous step to add at least one item.
              </Text>
            </View>
          ) : (
            items.map((item, index) => {
              const isLast = index === items.length - 1;
              const isAssigned = item.assignments.length > 0;
              const itemDisplayTitle =
                item.qty > 1 ? `${item.name} × ${item.qty}` : item.name;
              const subtitleText = isAssigned
                ? formatAssignmentSubtitle(item)
                : 'Not Assigned';

              return (
                <Pressable
                  key={item.id}
                  onPress={() => setActiveItemId(item.id)}
                  style={({ pressed }) => [
                    styles.itemRow,
                    !isLast && styles.itemRowDivider,
                    pressed && styles.itemRowPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${itemDisplayTitle}, Rp ${formatRupiahAmount(item.line_total)}, ${subtitleText}`}
                >
                  {/* Row 1: Item Name (with × qty if > 1) + Line Total */}
                  <View style={styles.itemTopLine}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {itemDisplayTitle}
                    </Text>

                    <Text style={styles.itemAmount}>
                      <Text style={styles.itemCurrency}>Rp </Text>
                      {formatRupiahAmount(item.line_total)}
                    </Text>
                  </View>

                  {/* Row 2: Assignment Status ("Not Assigned" or Figma BL-12 "Split equally · ...") + Chevron */}
                  <View style={styles.itemBottomLine}>
                    {!isAssigned ? (
                      <View style={styles.unassignedIndicator}>
                        <View style={styles.orangeDot} />
                        <Text style={styles.notAssignedText}>Not Assigned</Text>
                      </View>
                    ) : (
                      <Text style={styles.assignedSubtitleText} numberOfLines={1}>
                        {subtitleText}
                      </Text>
                    )}

                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={ThemeColors.textSecondary}
                    />
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        {/* Loading indicator if members are still fetching in background */}
        {isLoadingMembers && assignableMembers.length === 0 ? (
          <View style={styles.loadingHintRow}>
            <ActivityIndicator size="small" color={ThemeColors.primary} />
            <Text style={styles.loadingHintText}>
              Loading group members...
            </Text>
          </View>
        ) : null}

        {/* BL-12 AC #4: Per-Member Live Accumulated Subtotals Card */}
        {accumulationSummary.members.length > 0 ? (
          <View style={styles.summaryCard}>
            <Pressable
              onPress={() => setIsSummaryExpanded((prev) => !prev)}
              style={styles.summaryHeaderRow}
              accessibilityRole="button"
              accessibilityState={{ expanded: isSummaryExpanded }}
            >
              <View style={styles.summaryHeaderLeft}>
                <Text style={styles.summaryTitle}>Member Subtotals</Text>
                <Text style={styles.summaryMeta}>
                  Rp {formatRupiahAmount(accumulationSummary.totalAssignedSubtotal)}{' '}
                  / Rp {formatRupiahAmount(accumulationSummary.totalItemsSubtotal)}
                </Text>
              </View>

              <Ionicons
                name={isSummaryExpanded ? 'chevron-up' : 'chevron-down'}
                size={17}
                color={ThemeColors.textSecondary}
              />
            </Pressable>

            {isSummaryExpanded ? (
              <View style={styles.summaryBody}>
                {accumulationSummary.members.map((entry, idx) => {
                  const member = memberMap.get(entry.userId);
                  const displayName = member
                    ? member.isCurrentUser
                      ? `${member.name} (You)`
                      : member.name
                    : 'Member';
                  const isLastMember =
                    idx === accumulationSummary.members.length - 1;

                  const countLabel =
                    entry.sharedItemCount > 0
                      ? `${entry.itemCount} ${entry.itemCount === 1 ? 'item' : 'items'} · ${entry.sharedItemCount} shared`
                      : `${entry.itemCount} ${entry.itemCount === 1 ? 'item' : 'items'}`;

                  return (
                    <View
                      key={entry.userId}
                      style={[
                        styles.summaryMemberRow,
                        !isLastMember && styles.summaryMemberRowBorder,
                      ]}
                    >
                      <MemberAvatar
                        name={member?.name ?? 'Member'}
                        uri={member?.avatarUrl ?? null}
                        size={30}
                        seed={entry.userId}
                      />

                      <View style={styles.summaryMemberInfo}>
                        <Text style={styles.summaryMemberName} numberOfLines={1}>
                          {displayName}
                        </Text>
                        <Text style={styles.summaryMemberMeta} numberOfLines={1}>
                          {countLabel}
                        </Text>
                      </View>

                      <Text style={styles.summaryMemberAmount}>
                        <Text style={styles.itemCurrency}>Rp </Text>
                        {formatRupiahAmount(entry.itemSubtotal)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Warning Notice when unassigned items remain (BL-09 AC #2) */}
        {items.length > 0 && unassignedCount > 0 ? (
          <View style={styles.warningRow}>
            <View style={[styles.orangeDot, styles.warningDot]} />
            <Text style={styles.warningText}>
              {unassignedCount}{' '}
              {unassignedCount === 1
                ? 'item still needs an owner.'
                : 'items still need an owner.'}{" "}
              You can't finalize until every item is assigned.
            </Text>
          </View>
        ) : null}

        {/* Continue CTA (disabled slate-grey until every item is assigned, brand blue matching Figma BL-12 when ready) */}
        <Pressable
          onPress={handleContinue}
          style={({ pressed }) => [
            styles.continueButton,
            !canContinue && styles.continueButtonDisabled,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canContinue }}
          accessibilityLabel="Continue"
        >
          <Text style={styles.continueButtonText}>Continue</Text>
        </Pressable>
      </ScrollView>

      {/* Bottom Sheet Modal BL-09 (2) + BL-12 Shared Item Controls */}
      <AssignItemMembersModal
        visible={activeItem !== null}
        item={activeItem}
        members={assignableMembers}
        isLoadingMembers={isLoadingMembers}
        membersError={membersError}
        onRetryLoadMembers={loadGroupMembers}
        onSave={handleSaveItemAssignment}
        onClose={() => setActiveItemId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  flexOne: {
    flex: 1,
  },
  header: {
    paddingBottom: 22,
    borderBottomLeftRadius: Radius.panel,
    borderBottomRightRadius: Radius.panel,
    elevation: 6,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  headerContent: {
    minHeight: 54,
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
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 10,
    gap: 4,
  },
  headerTitle: {
    ...Typography.headerTitle,
    textAlign: 'center',
    color: ThemeColors.textOnPrimary,
  },
  contextPill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    maxWidth: '92%',
  },
  contextPillText: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 6,
  },
  membersErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ThemeColors.dangerSoft,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  membersErrorText: {
    flex: 1,
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.danger,
  },

  // Items Card (BL-09 (1) & BL-12)
  itemsCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    elevation: 3,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 12,
    gap: 6,
  },
  emptyTitle: {
    ...Typography.listTitle,
    color: ThemeColors.textPrimary,
  },
  emptySubtitle: {
    ...Typography.caption,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  itemRow: {
    paddingVertical: 15,
    gap: 7,
  },
  itemRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  itemRowPressed: {
    opacity: 0.72,
  },
  itemTopLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  itemName: {
    flex: 1,
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.button,
    lineHeight: 20,
    color: ThemeColors.textPrimary,
  },
  itemAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.button,
    lineHeight: 20,
    color: ThemeColors.textPrimary,
  },
  itemCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: FontSizes.caption,
    color: ThemeColors.textSecondary,
  },
  itemBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  unassignedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  orangeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: WARNING_ORANGE,
  },
  notAssignedText: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: WARNING_ORANGE,
  },
  assignedSubtitleText: {
    flex: 1,
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textSecondary,
  },

  loadingHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  loadingHintText: {
    ...Typography.caption,
    color: ThemeColors.textSecondary,
  },

  // BL-12 Member Subtotals Accumulation Card
  summaryCard: {
    marginTop: 16,
    backgroundColor: ThemeColors.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    elevation: 2,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryHeaderLeft: {
    flex: 1,
    gap: 2,
  },
  summaryTitle: {
    ...Typography.listTitle,
    color: ThemeColors.textPrimary,
  },
  summaryMeta: {
    ...Typography.caption,
    color: ThemeColors.textSecondary,
  },
  summaryBody: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
    paddingTop: 4,
  },
  summaryMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  summaryMemberRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  summaryMemberInfo: {
    flex: 1,
    gap: 1,
  },
  summaryMemberName: {
    ...Typography.inputText,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.textPrimary,
  },
  summaryMemberMeta: {
    ...Typography.caption,
    color: ThemeColors.textSecondary,
  },
  summaryMemberAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.sectionTitle,
    color: ThemeColors.primaryDark,
  },

  // Warning Notice below card
  warningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 18,
    paddingHorizontal: 10,
  },
  warningDot: {
    marginTop: 5,
  },
  warningText: {
    flex: 1,
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    lineHeight: 16,
    color: WARNING_ORANGE,
  },

  // Continue CTA
  continueButton: {
    marginTop: 22,
    minHeight: 50,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    elevation: 4,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  continueButtonDisabled: {
    backgroundColor: DISABLED_CTA_BG,
    elevation: 2,
    shadowOpacity: 0.1,
  },
  continueButtonText: {
    ...Typography.buttonPrimary,
    color: ThemeColors.textOnPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
