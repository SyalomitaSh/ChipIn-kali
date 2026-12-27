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
  formatRupiahAmount,
  getLocalTransactionDraft,
  saveLocalTransactionItems,
  type ItemAssignment,
  type TransactionItemRecord,
} from '@/services/transaction.service';

const SCREEN_BG = '#EDF3F9';
const WARNING_ORANGE = '#DC7612';
const DISABLED_CTA_BG = '#AAB5C1';
const MAX_VISIBLE_AVATARS = 4;

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function getMemberDisplayName(member: GroupMemberItem): string {
  if (member.full_name?.trim()) return member.full_name.trim();
  if (member.username?.trim()) return member.username.trim();
  return 'Member';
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
    selectedUserIds: string[],
  ) => {
    const validIds = new Set(assignableMembers.map((m) => m.userId));
    const filteredIds = selectedUserIds.filter((id) => validIds.has(id));

    setItems((prev) => {
      const nextItems = prev.map((item) => {
        if (item.id !== itemId) return item;

        const existingPortionByUser = new Map(
          item.assignments.map((a) => [a.user_id, a.share_portion]),
        );

        const nextAssignments: ItemAssignment[] = filteredIds.map((uid) => ({
          user_id: uid,
          share_portion: existingPortionByUser.get(uid) ?? 1,
        }));

        return {
          ...item,
          assignments: nextAssignments,
        };
      });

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

    const totalAssignedAmount = items.reduce(
      (sum, item) => sum + item.line_total,
      0,
    );

    Alert.alert(
      'Items Assigned!',
      `All ${items.length} ${items.length === 1 ? 'item has' : 'items have'} been assigned to group members (Subtotal: Rp ${formatRupiahAmount(totalAssignedAmount)}).\n\nNext steps (BL-12 shared item portions / Step 3 Additional Charges) will connect here next.`,
    );
  };

  const formatAssignedLabel = (assignedMembers: AssignableMemberOption[]) => {
    if (assignedMembers.length === 1) {
      const single = assignedMembers[0];
      return single.isCurrentUser ? `${single.name} (You)` : single.name;
    }

    if (
      assignableMembers.length > 1 &&
      assignedMembers.length === assignableMembers.length
    ) {
      return `All members (${assignedMembers.length})`;
    }

    if (assignedMembers.length === 2) {
      return `${assignedMembers[0].name}, ${assignedMembers[1].name}`;
    }

    return `${assignedMembers[0].name}, ${assignedMembers[1].name} +${assignedMembers.length - 2}`;
  };

  const headerContextLabel = groupName
    ? `${transactionTitle} · ${groupName}`
    : `${transactionTitle} · Personal bill`;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Brand Gradient Header matching Figma BL-09 (1) */}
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

        {/* Items Card matching Figma BL-09 (1) */}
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
              const assignedMembers = item.assignments
                .map((a) => memberMap.get(a.user_id))
                .filter((m): m is AssignableMemberOption => Boolean(m));
              const isAssigned = item.assignments.length > 0;
              const visibleAvatars = assignedMembers.slice(
                0,
                MAX_VISIBLE_AVATARS,
              );
              const overflowCount = Math.max(
                0,
                assignedMembers.length - MAX_VISIBLE_AVATARS,
              );

              const itemDisplayTitle =
                item.qty > 1 ? `${item.name} × ${item.qty}` : item.name;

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
                  accessibilityLabel={`${itemDisplayTitle}, Rp ${formatRupiahAmount(item.line_total)}, ${isAssigned ? 'Assigned' : 'Not Assigned'}`}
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

                  {/* Row 2: Assignment Status Indicator + Chevron */}
                  <View style={styles.itemBottomLine}>
                    {!isAssigned ? (
                      <View style={styles.unassignedIndicator}>
                        <View style={styles.orangeDot} />
                        <Text style={styles.notAssignedText}>Not Assigned</Text>
                      </View>
                    ) : (
                      <View style={styles.assignedRow}>
                        {visibleAvatars.length > 0 ? (
                          <View style={styles.avatarStack}>
                            {visibleAvatars.map((member, avatarIdx) => (
                              <View
                                key={member.userId}
                                style={[
                                  styles.stackedAvatarWrap,
                                  avatarIdx > 0 && styles.stackedAvatarOverlap,
                                ]}
                              >
                                <MemberAvatar
                                  name={member.name}
                                  uri={member.avatarUrl}
                                  size={22}
                                  borderWidth={1.5}
                                  borderColor={ThemeColors.surface}
                                  seed={member.userId}
                                />
                              </View>
                            ))}

                            {overflowCount > 0 ? (
                              <View
                                style={[
                                  styles.overflowAvatarBadge,
                                  styles.stackedAvatarOverlap,
                                ]}
                              >
                                <Text style={styles.overflowAvatarText}>
                                  +{overflowCount}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        ) : null}

                        <Text style={styles.assignedNamesText} numberOfLines={1}>
                          {assignedMembers.length > 0
                            ? formatAssignedLabel(assignedMembers)
                            : `${item.assignments.length} assigned`}
                        </Text>
                      </View>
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

        {/* Warning Notice (BL-09 AC #2 — matches Figma BL-09 (1) copy) */}
        {items.length > 0 ? (
          unassignedCount > 0 ? (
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
          ) : (
            <View style={styles.readyRow}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={ThemeColors.successText}
              />
              <Text style={styles.readyText}>
                All {items.length} {items.length === 1 ? 'item' : 'items'}{' '}
                assigned. Ready to continue!
              </Text>
            </View>
          )
        ) : null}

        {/* Continue CTA (disabled slate-grey until every item is assigned, brand blue when ready) */}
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

      {/* Bottom Sheet Modal BL-09 (2): Assign Group Members to Selected Item */}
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

  // Items Card (BL-09 (1))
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
    gap: 8,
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
  assignedRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stackedAvatarWrap: {
    borderRadius: 12,
  },
  stackedAvatarOverlap: {
    marginLeft: -7,
  },
  overflowAvatarBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ThemeColors.primarySoft,
    borderWidth: 1.5,
    borderColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overflowAvatarText: {
    fontFamily: FontFamilies.bold,
    fontSize: 9,
    color: ThemeColors.primary,
  },
  assignedNamesText: {
    flex: 1,
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.primary,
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

  // Warning / Ready Status Notice below card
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
  readyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 18,
    paddingHorizontal: 10,
  },
  readyText: {
    ...Typography.caption,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.successText,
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
