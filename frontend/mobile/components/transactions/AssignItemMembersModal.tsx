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
  formatRupiahAmount,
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

type AssignItemMembersModalProps = {
  visible: boolean;
  item: TransactionItemRecord | null;
  members: AssignableMemberOption[];
  isLoadingMembers: boolean;
  membersError: string | null;
  onRetryLoadMembers: () => void;
  onSave: (itemId: string, selectedUserIds: string[]) => void;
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

  useEffect(() => {
    if (!visible || !item) return;

    const validMemberIds = new Set(members.map((m) => m.userId));
    const initialIds = item.assignments
      .map((a) => a.user_id)
      .filter((id) => validMemberIds.size === 0 || validMemberIds.has(id));

    setSelectedUserIds(initialIds);
  }, [visible, item, members]);

  const allMemberIds = useMemo(() => members.map((m) => m.userId), [members]);

  const isAllSelected =
    allMemberIds.length > 0 &&
    allMemberIds.every((id) => selectedUserIds.includes(id));

  const hadPreviousAssignments = Boolean(item && item.assignments.length > 0);
  const canConfirm = selectedUserIds.length > 0;

  const perPersonEstimate =
    item && selectedUserIds.length > 1
      ? Math.round(item.line_total / selectedUserIds.length)
      : null;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(allMemberIds);
    }
  };

  const handleToggleMember = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleConfirm = () => {
    if (!item || !canConfirm) return;
    onSave(item.id, selectedUserIds);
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

                  {perPersonEstimate !== null ? (
                    <Text style={styles.splitEstimatePill}>
                      ~Rp {formatRupiahAmount(perPersonEstimate)} / person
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

          {/* Members Selection List (AC #3: only group members appear) */}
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
                      {member.username ? (
                        <Text style={styles.memberUsername} numberOfLines={1}>
                          @{member.username}
                        </Text>
                      ) : null}
                    </View>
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
    maxHeight: '80%',
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: ThemeColors.border,
    marginBottom: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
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
  splitEstimatePill: {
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
  listScroll: {
    maxHeight: 360,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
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
    marginTop: 18,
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
