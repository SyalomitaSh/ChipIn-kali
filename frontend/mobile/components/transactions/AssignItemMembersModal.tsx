import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MemberAvatar from '@/components/ui/MemberAvatar';
import {
  FontFamilies,
  FontSizes,
  Radius,
  ThemeColors,
  Typography,
} from '@/constants/theme';
import {
  allocateItemCost,
  isEqualSplit,
} from '@/services/splitCalculator';
import {
  formatRupiahAmount,
  type ItemAssignment,
  type TransactionItemRecord,
} from '@/services/transaction.service';

const DISABLED_CTA_BG = '#AAB5C1';

export type AssignableMemberOption = {
  userId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  isCurrentUser: boolean;
};

type SplitMode = 'equal' | 'portion';

type AssignItemMembersModalProps = {
  visible: boolean;
  item: TransactionItemRecord | null;
  members: AssignableMemberOption[];
  isLoadingMembers: boolean;
  membersError: string | null;
  onRetryLoadMembers: () => void;
  onSave: (itemId: string, assignments: ItemAssignment[]) => void;
  onClose: () => void;
};

export default function AssignItemMembersModal({
  visible,
  item,
  members,
  isLoadingMembers,
  membersError,
  onRetryLoadMembers,
  onSave,
  onClose,
}: AssignItemMembersModalProps) {
  const insets = useSafeAreaInsets();
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [portionsByUser, setPortionsByUser] = useState<Record<string, number>>(
    {},
  );
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');

  useEffect(() => {
    if (!visible || !item) return;

    const validMemberIds = new Set(members.map((m) => m.userId));
    const filteredAssignments = item.assignments.filter(
      (a) => validMemberIds.size === 0 || validMemberIds.has(a.user_id),
    );

    const nextSelected = filteredAssignments.map((a) => a.user_id);
    const nextPortions: Record<string, number> = {};
    for (const a of filteredAssignments) {
      nextPortions[a.user_id] = Math.max(1, Math.round(a.share_portion));
    }

    setSelectedUserIds(nextSelected);
    setPortionsByUser(nextPortions);
    setSplitMode(
      filteredAssignments.length >= 2 && !isEqualSplit(filteredAssignments)
        ? 'portion'
        : 'equal',
    );
  }, [visible, item, members]);

  const allMemberIds = useMemo(() => members.map((m) => m.userId), [members]);

  const isAllSelected =
    allMemberIds.length > 0 &&
    allMemberIds.every((id) => selectedUserIds.includes(id));

  const hadPreviousAssignments = Boolean(item && item.assignments.length > 0);
  const canConfirm = selectedUserIds.length > 0;
  const isSharedItem = selectedUserIds.length >= 2;

  // Build ordered draft assignments matching member display order for deterministic rounding
  const draftAssignments: ItemAssignment[] = useMemo(() => {
    const selectedSet = new Set(selectedUserIds);
    const orderedIds = members
      .map((m) => m.userId)
      .filter((id) => selectedSet.has(id));

    return orderedIds.map((uid) => ({
      user_id: uid,
      share_portion:
        splitMode === 'portion' && orderedIds.length >= 2
          ? Math.max(1, portionsByUser[uid] ?? 1)
          : 1,
    }));
  }, [members, selectedUserIds, splitMode, portionsByUser]);

  // BL-12 AC #2 & #3: Live exact Rupiah allocation with largest-remainder rounding
  const liveAllocationMap = useMemo(() => {
    if (!item || draftAssignments.length === 0) return {};
    const shares = allocateItemCost(item.line_total, draftAssignments);
    const map: Record<string, { amount: number; roundingDelta: number }> = {};
    for (const share of shares) {
      map[share.user_id] = {
        amount: share.amount,
        roundingDelta: share.rounding_delta,
      };
    }
    return map;
  }, [item, draftAssignments]);

  const totalRoundingDelta = useMemo(
    () =>
      Object.values(liveAllocationMap).reduce(
        (sum, entry) => sum + entry.roundingDelta,
        0,
      ),
    [liveAllocationMap],
  );

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(allMemberIds);
      setPortionsByUser((prev) => {
        const next = { ...prev };
        for (const id of allMemberIds) {
          if (!next[id]) next[id] = 1;
        }
        return next;
      });
    }
  };

  const handleToggleMember = (userId: string) => {
    setSelectedUserIds((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      return [...prev, userId];
    });

    setPortionsByUser((prev) => (prev[userId] ? prev : { ...prev, [userId]: 1 }));
  };

  const handleStepPortion = (userId: string, delta: number) => {
    setPortionsByUser((prev) => {
      const current = prev[userId] ?? 1;
      const next = Math.min(99, Math.max(1, current + delta));
      return { ...prev, [userId]: next };
    });
  };

  const handleSwitchMode = (nextMode: SplitMode) => {
    setSplitMode(nextMode);
    if (nextMode === 'equal') {
      // Reset portions back to 1:1 when switching back to equal split
      setPortionsByUser((prev) => {
        const reset: Record<string, number> = {};
        for (const id of Object.keys(prev)) {
          reset[id] = 1;
        }
        return reset;
      });
    }
  };

  const handleConfirm = () => {
    if (!item || !canConfirm) return;
    onSave(item.id, draftAssignments);
  };

  const handleClearAssignment = () => {
    if (!item) return;
    onSave(item.id, []);
  };

  const itemHeading = item
    ? item.qty > 1
      ? `${item.name} × ${item.qty}`
      : item.name
    : '';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close assign member sheet"
        />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 20) + 10 },
          ]}
        >
          {/* Grab Handle */}
          <View style={styles.handle} />

          {/* Header: Item Name + Price matching Figma BL-09 (2) */}
          <View style={styles.headerRow}>
            <View style={styles.headerTextBlock}>
              <Text style={styles.itemTitle} numberOfLines={2}>
                {itemHeading}
              </Text>

              {item ? (
                <View style={styles.priceMetaRow}>
                  <Text style={styles.itemPrice}>
                    <Text style={styles.itemPriceCurrency}>Rp </Text>
                    {formatRupiahAmount(item.line_total)}
                  </Text>

                  {isSharedItem ? (
                    <Text style={styles.splitCountPill}>
                      {splitMode === 'equal'
                        ? `Split equally · ${selectedUserIds.length}`
                        : `By portion · ${selectedUserIds.length}`}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            {hadPreviousAssignments ? (
              <Pressable
                onPress={handleClearAssignment}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.clearLink,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Clear item assignment"
              >
                <Text style={styles.clearLinkText}>Clear</Text>
              </Pressable>
            ) : null}
          </View>

          {/* BL-12 Split Mode Selector (only shown when sharing among >= 2 members) */}
          {isSharedItem ? (
            <View style={styles.splitControlsBlock}>
              <View style={styles.modeTrack}>
                <Pressable
                  onPress={() => handleSwitchMode('equal')}
                  style={[
                    styles.modeTab,
                    splitMode === 'equal' && styles.modeTabActive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: splitMode === 'equal' }}
                >
                  <Text
                    style={[
                      styles.modeTabText,
                      splitMode === 'equal' && styles.modeTabTextActive,
                    ]}
                  >
                    Split Equally
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleSwitchMode('portion')}
                  style={[
                    styles.modeTab,
                    splitMode === 'portion' && styles.modeTabActive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: splitMode === 'portion' }}
                >
                  <Text
                    style={[
                      styles.modeTabText,
                      splitMode === 'portion' && styles.modeTabTextActive,
                    ]}
                  >
                    By Portion
                  </Text>
                </Pressable>
              </View>

              {totalRoundingDelta > 0 && item ? (
                <View style={styles.roundingNoteRow}>
                  <Ionicons
                    name="information-circle-outline"
                    size={13}
                    color={ThemeColors.primaryMid}
                  />
                  <Text style={styles.roundingNoteText}>
                    Rounding remainder (+Rp {formatRupiahAmount(totalRoundingDelta)})
                    auto-allocated so shares sum exactly to Rp{' '}
                    {formatRupiahAmount(item.line_total)}.
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Members Selection List (AC #3 BL-09: only group members appear) */}
          {isLoadingMembers && members.length === 0 ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={ThemeColors.primary} />
              <Text style={styles.stateText}>Loading group members...</Text>
            </View>
          ) : membersError && members.length === 0 ? (
            <View style={styles.stateBox}>
              <Text style={styles.errorStateText}>{membersError}</Text>
              <Pressable
                onPress={onRetryLoadMembers}
                style={({ pressed }) => [
                  styles.retryChip,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.retryChipText}>Retry</Text>
              </Pressable>
            </View>
          ) : members.length === 0 ? (
            <View style={styles.stateBox}>
              <Text style={styles.stateText}>
                No eligible group members found.
              </Text>
            </View>
          ) : (
            <ScrollView
              style={styles.listScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Select All Row (exact Figma BL-09 (2)) */}
              {members.length > 1 ? (
                <Pressable
                  onPress={handleToggleSelectAll}
                  style={({ pressed }) => [
                    styles.memberRow,
                    styles.memberRowBorder,
                    pressed && styles.rowPressed,
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isAllSelected }}
                  accessibilityLabel="Select all group members"
                >
                  <View
                    style={[
                      styles.checkboxCircle,
                      isAllSelected && styles.checkboxCircleChecked,
                    ]}
                  >
                    {isAllSelected ? (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                    ) : null}
                  </View>

                  <Text style={styles.selectAllText}>Select All</Text>
                </Pressable>
              ) : null}

              {/* Individual Group Member Rows */}
              {members.map((member, index) => {
                const isSelected = selectedUserIds.includes(member.userId);
                const isLast = index === members.length - 1;
                const displayName = member.isCurrentUser
                  ? `${member.name} (You)`
                  : member.name;
                const allocation = liveAllocationMap[member.userId];
                const portion = portionsByUser[member.userId] ?? 1;

                return (
                  <Pressable
                    key={member.userId}
                    onPress={() => handleToggleMember(member.userId)}
                    style={({ pressed }) => [
                      styles.memberRow,
                      !isLast && styles.memberRowBorder,
                      pressed && styles.rowPressed,
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={displayName}
                  >
                    <View
                      style={[
                        styles.checkboxCircle,
                        isSelected && styles.checkboxCircleChecked,
                      ]}
                    >
                      {isSelected ? (
                        <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                      ) : null}
                    </View>

                    <MemberAvatar
                      name={member.name}
                      uri={member.avatarUrl}
                      size={36}
                      seed={member.userId}
                    />

                    <View style={styles.memberNameBlock}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {displayName}
                      </Text>
                      {isSelected && allocation ? (
                        <Text style={styles.memberAllocatedText}>
                          Rp {formatRupiahAmount(allocation.amount)}
                        </Text>
                      ) : member.username ? (
                        <Text style={styles.memberUsername} numberOfLines={1}>
                          @{member.username}
                        </Text>
                      ) : null}
                    </View>

                    {/* Custom share_portion stepper when By Portion mode is active */}
                    {isSelected && isSharedItem && splitMode === 'portion' ? (
                      <View style={styles.portionStepper}>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            handleStepPortion(member.userId, -1);
                          }}
                          disabled={portion <= 1}
                          style={({ pressed }) => [
                            styles.stepperBtn,
                            portion <= 1 && styles.stepperBtnDisabled,
                            pressed && styles.pressed,
                          ]}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease portion for ${member.name}`}
                        >
                          <Ionicons
                            name="remove"
                            size={14}
                            color={
                              portion <= 1
                                ? ThemeColors.textPlaceholder
                                : ThemeColors.primary
                            }
                          />
                        </Pressable>

                        <Text style={styles.portionValue}>{portion}×</Text>

                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            handleStepPortion(member.userId, 1);
                          }}
                          style={({ pressed }) => [
                            styles.stepperBtn,
                            pressed && styles.pressed,
                          ]}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase portion for ${member.name}`}
                        >
                          <Ionicons
                            name="add"
                            size={14}
                            color={ThemeColors.primary}
                          />
                        </Pressable>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Done CTA matching Figma BL-09 (2) */}
          <Pressable
            onPress={handleConfirm}
            disabled={!canConfirm}
            style={({ pressed }) => [
              styles.doneButton,
              !canConfirm && styles.doneButtonDisabled,
              pressed && canConfirm && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canConfirm }}
            accessibilityLabel="Done assigning item members"
          >
            <Text style={styles.doneButtonText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20, 38, 60, 0.48)',
  },
  sheet: {
    backgroundColor: ThemeColors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 12,
    maxHeight: '84%',
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: ThemeColors.border,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  headerTextBlock: {
    flex: 1,
    gap: 4,
  },
  itemTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: FontSizes.subtotalLabel,
    lineHeight: 21,
    color: ThemeColors.textPrimary,
  },
  priceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  itemPrice: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.sectionTitle,
    color: ThemeColors.textSecondary,
  },
  itemPriceCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: FontSizes.caption,
    color: ThemeColors.textMuted,
  },
  splitCountPill: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.primary,
    backgroundColor: ThemeColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  clearLink: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: Radius.pill,
  },
  clearLinkText: {
    ...Typography.caption,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.danger,
  },

  // BL-12 Split Mode Selector
  splitControlsBlock: {
    gap: 8,
    marginBottom: 10,
  },
  modeTrack: {
    flexDirection: 'row',
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.pill,
    padding: 3,
  },
  modeTab: {
    flex: 1,
    minHeight: 32,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  modeTabActive: {
    backgroundColor: ThemeColors.primary,
  },
  modeTabText: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textSecondary,
  },
  modeTabTextActive: {
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.textOnPrimary,
  },
  roundingNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roundingNoteText: {
    flex: 1,
    ...Typography.caption,
    color: ThemeColors.textSecondary,
  },

  listScroll: {
    maxHeight: 340,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  memberRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  rowPressed: {
    opacity: 0.72,
  },
  checkboxCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#9AAAB9',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ThemeColors.surface,
  },
  checkboxCircleChecked: {
    borderColor: ThemeColors.primary,
    backgroundColor: ThemeColors.primary,
  },
  selectAllText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.sectionTitle,
    color: ThemeColors.textPrimary,
  },
  memberNameBlock: {
    flex: 1,
    gap: 1,
  },
  memberName: {
    ...Typography.listTitle,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textPrimary,
  },
  memberUsername: {
    ...Typography.caption,
    color: ThemeColors.textSecondary,
  },
  memberAllocatedText: {
    ...Typography.caption,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.primary,
  },
  portionStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  stepperBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.5,
  },
  portionValue: {
    minWidth: 24,
    textAlign: 'center',
    ...Typography.caption,
    fontFamily: FontFamilies.bold,
    color: ThemeColors.primaryDark,
  },

  stateBox: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
  },
  stateText: {
    ...Typography.inputText,
    fontFamily: FontFamilies.regular,
    color: ThemeColors.textSecondary,
  },
  errorStateText: {
    ...Typography.inputText,
    color: ThemeColors.danger,
    textAlign: 'center',
  },
  retryChip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primarySoft,
  },
  retryChipText: {
    ...Typography.caption,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.primary,
  },
  doneButton: {
    marginTop: 16,
    minHeight: 50,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    elevation: 3,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  doneButtonDisabled: {
    backgroundColor: DISABLED_CTA_BG,
    elevation: 1,
    shadowOpacity: 0.08,
  },
  doneButtonText: {
    ...Typography.buttonPrimary,
    color: ThemeColors.textOnPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
