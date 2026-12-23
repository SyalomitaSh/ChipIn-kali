import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DatePickerModal, {
  formatDisplayDate,
  getTodayIsoDate,
} from '@/components/ui/DatePickerModal';
import MemberAvatar from '@/components/ui/MemberAvatar';
import {
  BrandGradient,
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/api';
import {
  getGroupMembers,
  type GroupMemberItem,
} from '@/services/group.service';
import {
  createTransaction,
  resolveTransactionDate,
} from '@/services/transaction.service';

const SCREEN_BG = '#EDF3F9';
const MIN_TITLE_LENGTH = 2;
const MAX_TITLE_LENGTH = 100;

type PayerOption = {
  userId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  isCurrentUser: boolean;
};

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function getMemberDisplayName(member: GroupMemberItem): string {
  if (member.full_name?.trim()) return member.full_name.trim();
  if (member.username?.trim()) return member.username.trim();
  return 'Member';
}

export default function NewTransactionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    groupName?: string | string[];
  }>();

  const groupIdParam = getFirstParam(params.groupId).trim();
  const groupNameParam = getFirstParam(params.groupName).trim();
  const linkedGroupId = groupIdParam || null;
  const linkedGroupName = linkedGroupId ? groupNameParam || 'Group' : null;

  const todayIso = useMemo(() => getTodayIsoDate(), []);

  // Form state (BL-10 AC #2, #3, #5)
  const [title, setTitle] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(null); // null -> defaults to today (AC #3)
  const [selectedPayer, setSelectedPayer] = useState<PayerOption | null>(null);

  // Validation errors
  const [titleError, setTitleError] = useState('');
  const [payerError, setPayerError] = useState('');

  // Pickers & submission state
  const [isPayerModalVisible, setIsPayerModalVisible] = useState(false);
  const [isDateModalVisible, setIsDateModalVisible] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<'ocr' | 'manual' | null>(
    null,
  );

  // Group members for Paid by picker
  const [groupMembers, setGroupMembers] = useState<GroupMemberItem[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    if (!linkedGroupId) return;

    setIsLoadingMembers(true);
    setMembersError(null);

    try {
      const response = await getGroupMembers(linkedGroupId);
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
  }, [linkedGroupId, router]);

  useEffect(() => {
    if (linkedGroupId) {
      loadMembers();
    }
  }, [linkedGroupId, loadMembers]);

  const payerOptions: PayerOption[] = useMemo(() => {
    if (linkedGroupId) {
      return groupMembers.map((member) => ({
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
  }, [groupMembers, linkedGroupId, user]);

  const effectiveDate = resolveTransactionDate(selectedDate);
  const isTodaySelected = effectiveDate === todayIso;

  const validateForm = (): boolean => {
    Keyboard.dismiss();

    const trimmedTitle = title.trim();
    let isValid = true;

    if (!trimmedTitle) {
      setTitleError('Transaction name is required.');
      isValid = false;
    } else if (trimmedTitle.length < MIN_TITLE_LENGTH) {
      setTitleError(
        `Transaction name must be at least ${MIN_TITLE_LENGTH} characters.`,
      );
      isValid = false;
    } else if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      setTitleError(
        `Transaction name must be at most ${MAX_TITLE_LENGTH} characters.`,
      );
      isValid = false;
    } else {
      setTitleError('');
    }

    if (!selectedPayer) {
      setPayerError('Please select who paid for this transaction.');
      isValid = false;
    } else {
      setPayerError('');
    }

    return isValid;
  };

  const handleOpenPayerPicker = () => {
    Keyboard.dismiss();
    setIsPayerModalVisible(true);
    if (linkedGroupId && groupMembers.length === 0 && !isLoadingMembers) {
      loadMembers();
    }
  };

  const handleProceed = async (mode: 'ocr' | 'manual') => {
    if (submittingMode !== null) return;
    if (!validateForm() || !selectedPayer) return;

    setSubmittingMode(mode);

    try {
      const { transaction, syncedWithBackend } = await createTransaction({
        groupId: linkedGroupId,
        groupName: linkedGroupName,
        paidByName: selectedPayer.name,
        inputMethod: mode,
        payload: {
          title: title.trim(),
          date: effectiveDate,
          paid_by: selectedPayer.userId,
        },
      });

      if (mode === 'ocr') {
        // AC #4: OCR / Scan receipt flow -> jump into BL-20 scanner with full context
        router.push({
          pathname: '/(receipts)/scan',
          params: {
            ...(linkedGroupId ? { groupId: linkedGroupId } : {}),
            ...(linkedGroupName ? { groupName: linkedGroupName } : {}),
            transactionId: transaction.id,
            transactionTitle: transaction.title,
            transactionDate: transaction.date,
            paidByUserId: transaction.paid_by,
            paidByName: selectedPayer.name,
          },
        });
        return;
      }

      // AC #4: Manual item entry flow -> ready to plug directly into BL-11 next
      const contextLabel = linkedGroupName
        ? `Group: ${linkedGroupName}`
        : 'Personal bill (no group)';
      const syncNote = syncedWithBackend
        ? 'Saved to server. Manual item input screen (BL-11) will connect here next.'
        : 'Saved as draft locally (backend transactions API is still in progress). Manual item input screen (BL-11) will connect here next.';

      Alert.alert(
        'Transaction Ready',
        `Title: ${transaction.title}\n${contextLabel}\nDate: ${formatDisplayDate(transaction.date)}\nPaid by: ${selectedPayer.name}\n\n${syncNote}`,
      );
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401 || error.code === 'UNAUTHORIZED') {
          Alert.alert(
            'Session Expired',
            'Please sign in again to create a transaction.',
            [
              {
                text: 'OK',
                onPress: () => router.replace('/(auth)/login'),
              },
            ],
          );
          return;
        }

        if (
          error.status === 403 ||
          error.code === 'FORBIDDEN' ||
          error.code === 'GROUP_ACCESS_INACTIVE'
        ) {
          Alert.alert(
            'Access Restricted',
            'You must be an active member of this group to create a transaction.',
          );
          return;
        }

        Alert.alert('Unable to Create Transaction', error.message);
      } else {
        Alert.alert(
          'Connection Error',
          'Unable to reach the server. Please check your connection and try again.',
        );
      }
    } finally {
      setSubmittingMode(null);
    }
  };

  const isSubmitting = submittingMode !== null;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Brand Gradient Header matching Figma BL-10 (2) */}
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
            disabled={isSubmitting}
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
            <Text style={styles.headerTitle}>New Transaction</Text>
            <View style={styles.contextPill}>
              <Ionicons
                name={linkedGroupName ? 'people-outline' : 'person-outline'}
                size={11}
                color="rgba(255, 255, 255, 0.9)"
              />
              <Text style={styles.contextPillText} numberOfLines={1}>
                {linkedGroupName ?? 'Personal bill'}
              </Text>
            </View>
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </LinearGradient>

      {/* Form Body */}
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Transaction name (BL-10 AC #2) */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Transaction name</Text>

            <View
              style={[
                styles.nameInputWrap,
                titleError ? styles.nameInputWrapError : null,
              ]}
            >
              <TextInput
                value={title}
                onChangeText={(val) => {
                  setTitle(val);
                  if (titleError) setTitleError('');
                }}
                placeholder="e.g. Warmindo"
                placeholderTextColor={ThemeColors.textPlaceholder}
                style={styles.nameInput}
                maxLength={MAX_TITLE_LENGTH}
                returnKeyType="done"
                editable={!isSubmitting}
              />

              {title.length > 0 && !isSubmitting ? (
                <Pressable
                  onPress={() => setTitle('')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear transaction name"
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={ThemeColors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>

            {titleError ? (
              <Text style={styles.errorText}>{titleError}</Text>
            ) : null}
          </View>

          {/* Paid by Row (BL-10 AC #5 — matches Figma BL-10 (2)) */}
          <View style={styles.metaGroup}>
            <View style={styles.inlineRow}>
              <Text style={styles.rowLabel}>Paid by</Text>

              <Pressable
                onPress={handleOpenPayerPicker}
                disabled={isSubmitting}
                style={({ pressed }) => [
                  styles.payerTrigger,
                  pressed && styles.pressed,
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Select who paid"
              >
                {selectedPayer ? (
                  <>
                    <MemberAvatar
                      name={selectedPayer.name}
                      uri={selectedPayer.avatarUrl}
                      size={32}
                      seed={selectedPayer.userId}
                    />
                    <Text style={styles.payerSelectedName} numberOfLines={1}>
                      {selectedPayer.isCurrentUser
                        ? `${selectedPayer.name} (You)`
                        : selectedPayer.name}
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={styles.unassignedDot} />
                    <Text style={styles.unassignedText}>Unassigned</Text>
                  </>
                )}

                <Ionicons
                  name="chevron-down"
                  size={16}
                  color={ThemeColors.textSecondary}
                />
              </Pressable>
            </View>

            {payerError ? (
              <Text style={styles.errorText}>{payerError}</Text>
            ) : null}

            {/* Date Row (BL-10 AC #3: optional picker, automatically defaults to today) */}
            <View style={styles.inlineRow}>
              <Text style={styles.rowLabel}>Date</Text>

              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setIsDateModalVisible(true);
                }}
                disabled={isSubmitting}
                style={({ pressed }) => [
                  styles.dateTrigger,
                  pressed && styles.pressed,
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Select transaction date"
              >
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={ThemeColors.primary}
                />
                <Text style={styles.dateValueText}>
                  {isTodaySelected
                    ? `Today · ${formatDisplayDate(effectiveDate)}`
                    : formatDisplayDate(effectiveDate)}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={15}
                  color={ThemeColors.textSecondary}
                />
              </Pressable>
            </View>
          </View>

          {/* Ticket-Notched Gradient Card: Scan receipt (Figma BL-10 (2) & AC #4) */}
          <Pressable
            onPress={() => handleProceed('ocr')}
            disabled={isSubmitting}
            style={({ pressed }) => [
              styles.ticketOuterWrap,
              pressed && styles.pressed,
              isSubmitting && styles.disabledOpacity,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Scan receipt"
          >
            <LinearGradient
              colors={BrandGradient.colors}
              locations={BrandGradient.locations}
              start={BrandGradient.start}
              end={BrandGradient.end}
              style={styles.ticketCard}
            >
              <View style={styles.scanIconCircle}>
                {submittingMode === 'ocr' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="scan-outline" size={22} color="#FFFFFF" />
                )}
              </View>

              <View style={styles.ticketTextBlock}>
                <Text style={styles.ticketTitle}>Scan receipt</Text>
                <Text style={styles.ticketSubtitle}>
                  Take a photo or upload one. We read the items for you.
                </Text>
              </View>
            </LinearGradient>

            {/* Left & Right Semicircular Ticket Cutouts matching Figma */}
            <View
              pointerEvents="none"
              style={[styles.ticketNotch, styles.ticketNotchLeft]}
            />
            <View
              pointerEvents="none"
              style={[styles.ticketNotch, styles.ticketNotchRight]}
            />
          </Pressable>

          {/* OR Divider */}
          <View style={styles.orDividerRow}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>OR</Text>
            <View style={styles.orLine} />
          </View>

          {/* Enter items manually CTA (Figma BL-10 (2) & AC #4) */}
          <Pressable
            onPress={() => handleProceed('manual')}
            disabled={isSubmitting}
            style={({ pressed }) => [
              styles.manualButton,
              pressed && styles.pressed,
              isSubmitting && styles.disabledOpacity,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Enter items manually"
          >
            {submittingMode === 'manual' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.manualButtonText}>Enter items manually</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Payer Picker Bottom Sheet Modal */}
      <Modal
        visible={isPayerModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setIsPayerModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setIsPayerModalVisible(false)}
          />

          <View
            style={[
              styles.payerSheet,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Paid by</Text>
              <Pressable
                onPress={() => setIsPayerModalVisible(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close payer selector"
              >
                <Ionicons
                  name="close"
                  size={22}
                  color={ThemeColors.textSecondary}
                />
              </Pressable>
            </View>

            <Text style={styles.sheetSubtitle}>
              {linkedGroupName
                ? `Choose who paid at checkout for ${linkedGroupName}.`
                : 'Select yourself as the payer for this personal bill.'}
            </Text>

            {isLoadingMembers && payerOptions.length === 0 ? (
              <View style={styles.sheetStateBox}>
                <ActivityIndicator size="small" color={ThemeColors.primary} />
                <Text style={styles.sheetStateText}>Loading members...</Text>
              </View>
            ) : membersError && payerOptions.length === 0 ? (
              <View style={styles.sheetStateBox}>
                <Text style={styles.sheetErrorText}>{membersError}</Text>
                <Pressable
                  onPress={loadMembers}
                  style={styles.retryChip}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryChipText}>Retry</Text>
                </Pressable>
              </View>
            ) : (
              <ScrollView
                style={styles.payerListScroll}
                showsVerticalScrollIndicator={false}
              >
                {payerOptions.map((option, index) => {
                  const isSelected = selectedPayer?.userId === option.userId;
                  const isLast = index === payerOptions.length - 1;

                  return (
                    <Pressable
                      key={option.userId}
                      onPress={() => {
                        setSelectedPayer(option);
                        setPayerError('');
                        setIsPayerModalVisible(false);
                      }}
                      style={({ pressed }) => [
                        styles.payerRow,
                        !isLast && styles.payerRowBorder,
                        isSelected && styles.payerRowSelected,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <MemberAvatar
                        name={option.name}
                        uri={option.avatarUrl}
                        size={40}
                        seed={option.userId}
                      />

                      <View style={styles.payerInfo}>
                        <Text style={styles.payerName} numberOfLines={1}>
                          {option.isCurrentUser
                            ? `${option.name} (You)`
                            : option.name}
                        </Text>
                        {option.username ? (
                          <Text style={styles.payerUsername} numberOfLines={1}>
                            @{option.username}
                          </Text>
                        ) : null}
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
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Date Picker Modal (BL-10 AC #3: clearing resets to Today default) */}
      <DatePickerModal
        visible={isDateModalVisible}
        title="Transaction Date"
        value={effectiveDate}
        maxDate={todayIso}
        onSelect={(isoDate) => {
          setSelectedDate(isoDate);
          setIsDateModalVisible(false);
        }}
        onClear={() => {
          setSelectedDate(null);
          setIsDateModalVisible(false);
        }}
        onClose={() => setIsDateModalVisible(false)}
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
    paddingBottom: 24,
    borderBottomLeftRadius: Radius.panel,
    borderBottomRightRadius: Radius.panel,
    elevation: 6,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  headerContent: {
    minHeight: 56,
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
    gap: 5,
  },
  headerTitle: {
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 19,
    lineHeight: 24,
    color: ThemeColors.textOnPrimary,
  },
  contextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    maxWidth: '90%',
  },
  contextPillText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 28,
  },
  fieldGroup: {
    marginBottom: 24,
  },
  fieldLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
    marginBottom: 10,
  },
  nameInputWrap: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: ThemeColors.surface,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    elevation: 2,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  nameInputWrapError: {
    borderColor: ThemeColors.danger,
  },
  nameInput: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.textPrimary,
    paddingVertical: 12,
  },
  errorText: {
    marginTop: 6,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  metaGroup: {
    gap: 14,
    marginBottom: 28,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 38,
    gap: 12,
  },
  rowLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  payerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: '68%',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: Radius.pill,
  },
  unassignedDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7588A0',
  },
  unassignedText: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  payerSelectedName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
    flexShrink: 1,
  },
  dateTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.surface,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
  },
  dateValueText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textPrimary,
  },

  // Ticket-Notched Scan Receipt Card (Figma BL-10 (2))
  ticketOuterWrap: {
    position: 'relative',
    borderRadius: 18,
    elevation: 6,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
  },
  ticketCard: {
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    overflow: 'hidden',
  },
  scanIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketTextBlock: {
    flex: 1,
    gap: 3,
  },
  ticketTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
    lineHeight: 20,
    color: ThemeColors.textOnPrimary,
  },
  ticketSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.86)',
  },
  ticketNotch: {
    position: 'absolute',
    top: '50%',
    marginTop: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: SCREEN_BG,
  },
  ticketNotchLeft: {
    left: -9,
  },
  ticketNotchRight: {
    right: -9,
  },

  // OR Divider
  orDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 22,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#C5D3E1',
  },
  orText: {
    marginHorizontal: 14,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textSecondary,
  },

  // Manual Entry CTA
  manualButton: {
    minHeight: 52,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    elevation: 4,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  manualButtonText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: ThemeColors.textOnPrimary,
  },

  // Payer Bottom Sheet Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20, 38, 60, 0.45)',
  },
  payerSheet: {
    backgroundColor: ThemeColors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '72%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: ThemeColors.border,
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    color: ThemeColors.textPrimary,
  },
  sheetSubtitle: {
    marginTop: 4,
    marginBottom: 14,
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
  },
  payerListScroll: {
    maxHeight: 360,
  },
  payerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
  },
  payerRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  payerRowSelected: {
    backgroundColor: ThemeColors.primarySoft,
  },
  payerInfo: {
    flex: 1,
    gap: 2,
  },
  payerName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  payerUsername: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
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
  sheetStateBox: {
    paddingVertical: 26,
    alignItems: 'center',
    gap: 10,
  },
  sheetStateText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    color: ThemeColors.textSecondary,
  },
  sheetErrorText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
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
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.primary,
  },
  pressed: {
    opacity: 0.78,
  },
  disabledOpacity: {
    opacity: 0.65,
  },
});
