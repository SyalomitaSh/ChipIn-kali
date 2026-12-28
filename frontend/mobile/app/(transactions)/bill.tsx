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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  formatDisplayDate,
  getTodayIsoDate,
} from '@/components/ui/DatePickerModal';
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
  fetchTransactionBill,
  type BillMemberPaymentStatus,
  type BillMemberProfileLookup,
  type TransactionBillSummary,
} from '@/services/bill.service';
import {
  getGroupMembers,
  type GroupMemberItem,
} from '@/services/group.service';
import {
  formatRupiahAmount,
  getLocalTransactionDraft,
  type TransactionRecord,
} from '@/services/transaction.service';

const SCREEN_BG = '#EDF3F9';
const STATUS_PAID_GREEN = '#1FA65A';
const STATUS_UNPAID_ORANGE = '#DC7612';

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function getMemberDisplayName(member: GroupMemberItem): string {
  if (member.full_name?.trim()) return member.full_name.trim();
  if (member.username?.trim()) return member.username.trim();
  return 'Member';
}

export default function BillDetailsScreen() {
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

  const draftTransaction = useMemo<TransactionRecord | null>(() => {
    if (!transactionId) return null;
    return getLocalTransactionDraft(transactionId);
  }, [transactionId]);

  const groupId =
    getFirstParam(params.groupId).trim() || draftTransaction?.group_id || null;
  const groupName =
    getFirstParam(params.groupName).trim() ||
    draftTransaction?.group_name ||
    null;

  const [bill, setBill] = useState<TransactionBillSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selected member whose breakdown is displayed in the bottom card (defaults to current user)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  // Local payment status overrides (enables testing "Mark my share as paid" smoothly until BL-32 BE ships)
  const [paymentOverrides, setPaymentOverrides] = useState<
    Record<string, BillMemberPaymentStatus>
  >({});

  const loadBillSummary = useCallback(async () => {
    if (!draftTransaction) {
      setError('Transaction details could not be found.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const profiles: BillMemberProfileLookup[] = [];

      if (groupId) {
        try {
          const membersResp = await getGroupMembers(groupId);
          for (const member of membersResp.data?.members ?? []) {
            profiles.push({
              userId: member.user_id,
              name: getMemberDisplayName(member),
              avatarUrl: member.avatar_url,
              isCurrentUser: Boolean(user?.id && member.user_id === user.id),
            });
          }
        } catch (memberErr) {
          if (memberErr instanceof ApiError && memberErr.status === 401) {
            router.replace('/(auth)/login');
            return;
          }
          // Non-fatal fallback: continue with current user profile so local bill still renders
        }
      }

      if (user && !profiles.some((p) => p.userId === user.id)) {
        profiles.push({
          userId: user.id,
          name: user.full_name?.trim() || user.username || 'You',
          avatarUrl: user.avatar_url ?? null,
          isCurrentUser: true,
        });
      }

      const summary = await fetchTransactionBill({
        transaction: draftTransaction,
        memberProfiles: profiles,
        currentUserId: user?.id ?? null,
      });

      setBill(summary);

      // Default breakdown target to current user if part of bill, otherwise first member
      const meInBill = summary.members.find((m) => m.is_current_user);
      setSelectedUserId((prev) => {
        if (prev && summary.members.some((m) => m.user_id === prev)) {
          return prev;
        }
        return meInBill?.user_id ?? summary.members[0]?.user_id ?? null;
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/(auth)/login');
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load bill details right now.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [draftTransaction, groupId, router, user]);

  useEffect(() => {
    loadBillSummary();
  }, [loadBillSummary]);

  const effectiveMembers = useMemo(() => {
    if (!bill) return [];
    return bill.members.map((member) => ({
      ...member,
      payment_status: paymentOverrides[member.user_id] ?? member.payment_status,
    }));
  }, [bill, paymentOverrides]);

  const paidCount = useMemo(
    () => effectiveMembers.filter((m) => m.payment_status === 'paid').length,
    [effectiveMembers],
  );

  const totalMembersCount = effectiveMembers.length;
  const progressRatio =
    totalMembersCount > 0 ? paidCount / totalMembersCount : 0;

  const currentUserMember = useMemo(
    () => effectiveMembers.find((m) => m.is_current_user) ?? null,
    [effectiveMembers],
  );

  const inspectedMember = useMemo(() => {
    if (effectiveMembers.length === 0) return null;
    return (
      effectiveMembers.find((m) => m.user_id === selectedUserId) ??
      currentUserMember ??
      effectiveMembers[0]
    );
  }, [effectiveMembers, selectedUserId, currentUserMember]);

  const handleToggleMySharePaid = () => {
    if (!currentUserMember) return;

    if (currentUserMember.is_payer) {
      Alert.alert(
        'Already Settled',
        'You paid this bill at checkout, so your share is already marked as paid.',
      );
      return;
    }

    const nextStatus: BillMemberPaymentStatus =
      currentUserMember.payment_status === 'paid' ? 'unpaid' : 'paid';

    setPaymentOverrides((prev) => ({
      ...prev,
      [currentUserMember.user_id]: nextStatus,
    }));
  };

  const handleFinishToGroupOrHome = () => {
    if (groupId) {
      router.replace('/(tabs)');
      setTimeout(() => {
        router.push({
          pathname: '/(groups)/[groupId]',
          params: {
            groupId,
            name: groupName || 'Group',
          },
        });
      }, 60);
      return;
    }

    router.replace('/(tabs)');
  };

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const formattedDateLabel = bill
    ? bill.date === todayIso
      ? 'Today'
      : formatDisplayDate(bill.date)
    : '';

  const subtitleParts = [
    bill?.group_name || 'Personal bill',
    formattedDateLabel,
    bill?.paid_by_name ? `Paid by ${bill.paid_by_name}` : null,
  ].filter(Boolean);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Brand Gradient Header matching Figma BL-16 & 32 */}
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

          <Text style={styles.headerTitle}>Bill Details</Text>

          <View style={styles.headerSpacer} />
        </View>
      </LinearGradient>

      {isLoading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color={ThemeColors.primary} />
          <Text style={styles.stateSubtitle}>Calculating bill breakdown...</Text>
        </View>
      ) : error || !bill ? (
        <View style={styles.centeredState}>
          <View style={styles.errorIconCircle}>
            <Ionicons
              name="alert-circle-outline"
              size={28}
              color={ThemeColors.danger}
            />
          </View>
          <Text style={styles.stateTitle}>Unable to show bill</Text>
          <Text style={styles.stateSubtitle}>
            {error || 'No bill data available.'}
          </Text>
          <Pressable
            onPress={loadBillSummary}
            style={({ pressed }) => [
              styles.retryButton,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 28 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Hero Summary (exact Figma BL-16 & 32) */}
          <View style={styles.heroBlock}>
            <Text style={styles.billTitle}>{bill.title}</Text>
            <Text style={styles.billMeta}>{subtitleParts.join(' · ')}</Text>

            <Text
              style={styles.grandTotalText}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              <Text style={styles.grandTotalCurrency}>Rp </Text>
              {formatRupiahAmount(bill.total)}
            </Text>

            {/* Paid Progress Bar ("1 of 5 paid") */}
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.round(progressRatio * 100)}%` },
                ]}
              />
            </View>
            <Text style={styles.progressLabel}>
              {paidCount} of {totalMembersCount} paid
            </Text>
          </View>

          {/* Section 1: Each person pays (Figma BL-16 & 32) */}
          <Text style={styles.sectionTitle}>Each person pays</Text>

          <View style={styles.card}>
            {effectiveMembers.map((member, index) => {
              const isSelected = inspectedMember?.user_id === member.user_id;
              const isPaid = member.payment_status === 'paid';
              const displayName = member.is_current_user
                ? `${member.name} (You)`
                : member.name;

              return (
                <Pressable
                  key={member.user_id}
                  onPress={() => setSelectedUserId(member.user_id)}
                  style={({ pressed }) => [
                    styles.memberRow,
                    index < effectiveMembers.length - 1 &&
                      styles.memberRowBorder,
                    isSelected && styles.memberRowSelected,
                    pressed && styles.rowPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Inspect breakdown for ${displayName}, Rp ${formatRupiahAmount(member.total)}`}
                >
                  <MemberAvatar
                    name={member.name}
                    uri={member.avatar_url}
                    size={38}
                    seed={member.user_id}
                  />

                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {displayName}
                    </Text>
                    <Text style={styles.memberAmount}>
                      <Text style={styles.smallCurrency}>Rp </Text>
                      {formatRupiahAmount(member.total)}
                    </Text>
                  </View>

                  <View style={styles.statusWrap}>
                    <View
                      style={[
                        styles.statusDot,
                        {
                          backgroundColor: isPaid
                            ? STATUS_PAID_GREEN
                            : STATUS_UNPAID_ORANGE,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: isPaid
                            ? STATUS_PAID_GREEN
                            : STATUS_UNPAID_ORANGE,
                        },
                      ]}
                    >
                      {isPaid ? 'Paid' : 'Not Paid'}
                    </Text>
                  </View>
                </Pressable>
              );
            })}

            {/* Card Footer Total (verifies sum of all members === bill total) */}
            <View style={styles.cardTotalRow}>
              <Text style={styles.cardTotalLabel}>Total</Text>
              <Text style={styles.cardTotalAmount}>
                <Text style={styles.totalCurrency}>Rp </Text>
                {formatRupiahAmount(bill.total)}
              </Text>
            </View>
          </View>

          {/* Primary Action Button (exact Figma BL-16 & 32 placement) */}
          {currentUserMember && !currentUserMember.is_payer ? (
            <Pressable
              onPress={handleToggleMySharePaid}
              style={({ pressed }) => [
                styles.primaryCta,
                currentUserMember.payment_status === 'paid' &&
                  styles.primaryCtaSettled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.primaryCtaText,
                  currentUserMember.payment_status === 'paid' &&
                    styles.primaryCtaSettledText,
                ]}
              >
                {currentUserMember.payment_status === 'paid'
                  ? 'Marked as paid (Tap to undo)'
                  : 'Mark my share as paid'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleFinishToGroupOrHome}
              style={({ pressed }) => [
                styles.primaryCta,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryCtaText}>
                {groupName ? `Done · Back to ${groupName}` : 'Done · Back to Home'}
              </Text>
            </Pressable>
          )}

          {/* Section 2: Member Breakdown Card (BL-16 AC #1 & #2) */}
          {inspectedMember ? (
            <>
              <View style={styles.breakdownHeaderRow}>
                <Text style={styles.sectionTitle}>
                  {inspectedMember.is_current_user
                    ? 'Your breakdown'
                    : `${inspectedMember.name}'s breakdown`}
                </Text>

                {effectiveMembers.length > 1 ? (
                  <Text style={styles.breakdownHint}>Tap member above</Text>
                ) : null}
              </View>

              <View style={styles.card}>
                {/* Own Items Summary + Itemized List */}
                <View style={styles.breakdownLine}>
                  <Text style={styles.breakdownLabel}>Own Items</Text>
                  <Text style={styles.breakdownAmount}>
                    <Text style={styles.smallCurrency}>Rp </Text>
                    {formatRupiahAmount(inspectedMember.own_items_total)}
                  </Text>
                </View>

                {inspectedMember.own_items.length > 0 ? (
                  <View style={styles.subItemsList}>
                    {inspectedMember.own_items.map((item) => (
                      <View
                        key={`own-${item.id}`}
                        style={styles.subItemRow}
                      >
                        <Text style={styles.subItemName} numberOfLines={1}>
                          • {item.qty > 1 ? `${item.name} × ${item.qty}` : item.name}
                        </Text>
                        <Text style={styles.subItemPrice}>
                          Rp {formatRupiahAmount(item.amount)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Shared Items Summary + Itemized Portion List */}
                <View style={styles.breakdownLine}>
                  <Text style={styles.breakdownLabel}>Shared Items</Text>
                  <Text style={styles.breakdownAmount}>
                    <Text style={styles.smallCurrency}>Rp </Text>
                    {formatRupiahAmount(inspectedMember.shared_items_total)}
                  </Text>
                </View>

                {inspectedMember.shared_items.length > 0 ? (
                  <View style={styles.subItemsList}>
                    {inspectedMember.shared_items.map((item) => {
                      const portionTag =
                        item.sharePortion && item.totalPortions
                          ? ` (${item.sharePortion}/${item.totalPortions})`
                          : item.sharedMemberCount
                            ? ` (1/${item.sharedMemberCount})`
                            : '';

                      return (
                        <View
                          key={`shared-${item.id}`}
                          style={styles.subItemRow}
                        >
                          <Text style={styles.subItemName} numberOfLines={1}>
                            •{' '}
                            {item.qty > 1
                              ? `${item.name} × ${item.qty}`
                              : item.name}
                            {portionTag}
                          </Text>
                          <Text style={styles.subItemPrice}>
                            Rp {formatRupiahAmount(item.amount)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {/* Tax, Service Charge, Shipping, Discount (BL-16 AC #1) */}
                <View style={styles.breakdownLine}>
                  <Text style={styles.breakdownLabel}>Tax</Text>
                  <Text style={styles.breakdownAmount}>
                    <Text style={styles.smallCurrency}>Rp </Text>
                    {formatRupiahAmount(inspectedMember.tax)}
                  </Text>
                </View>

                <View style={styles.breakdownLine}>
                  <Text style={styles.breakdownLabel}>Service Charge</Text>
                  <Text style={styles.breakdownAmount}>
                    <Text style={styles.smallCurrency}>Rp </Text>
                    {formatRupiahAmount(inspectedMember.service_charge)}
                  </Text>
                </View>

                <View style={styles.breakdownLine}>
                  <Text style={styles.breakdownLabel}>Shipping</Text>
                  <Text style={styles.breakdownAmount}>
                    <Text style={styles.smallCurrency}>Rp </Text>
                    {formatRupiahAmount(inspectedMember.shipping)}
                  </Text>
                </View>

                <View style={styles.breakdownLine}>
                  <Text style={styles.breakdownLabel}>Discount</Text>
                  <Text
                    style={[
                      styles.breakdownAmount,
                      inspectedMember.discount < 0 && styles.discountNegativeText,
                    ]}
                  >
                    {inspectedMember.discount < 0 ? '-' : ''}
                    <Text style={styles.smallCurrency}>Rp </Text>
                    {formatRupiahAmount(Math.abs(inspectedMember.discount))}
                  </Text>
                </View>

                {bill.rounding_adjustment !== 0 ? (
                  <View style={styles.breakdownLine}>
                    <Text style={styles.breakdownLabel}>
                      Rounding Adjustment
                    </Text>
                    <Text style={styles.breakdownAmount}>
                      <Text style={styles.smallCurrency}>Rp </Text>
                      {formatRupiahAmount(bill.rounding_adjustment)}
                    </Text>
                  </View>
                ) : null}

                {/* Breakdown Total */}
                <View style={styles.cardTotalRow}>
                  <Text style={styles.cardTotalLabel}>Total</Text>
                  <Text style={styles.cardTotalAmount}>
                    <Text style={styles.totalCurrency}>Rp </Text>
                    {formatRupiahAmount(inspectedMember.total)}
                  </Text>
                </View>

                {/* Pay-to instruction matching Tagihan & Pembayaran API contract */}
                <View
                  style={[
                    styles.payToBanner,
                    inspectedMember.pay_to === null && styles.payToBannerPayer,
                  ]}
                >
                  <Ionicons
                    name={
                      inspectedMember.pay_to === null
                        ? 'checkmark-circle-outline'
                        : 'swap-horizontal-outline'
                    }
                    size={15}
                    color={
                      inspectedMember.pay_to === null
                        ? STATUS_PAID_GREEN
                        : ThemeColors.primary
                    }
                  />
                  <Text
                    style={[
                      styles.payToText,
                      inspectedMember.pay_to === null && styles.payToTextPayer,
                    ]}
                  >
                    {inspectedMember.pay_to === null
                      ? inspectedMember.is_current_user
                        ? 'You paid this bill at checkout.'
                        : `${inspectedMember.name} paid this bill at checkout.`
                      : `Pay Rp ${formatRupiahAmount(inspectedMember.total)} to ${inspectedMember.pay_to.name}`}
                  </Text>
                </View>
              </View>
            </>
          ) : null}

          {/* Secondary Finish Link when top CTA is "Mark my share as paid" */}
          {currentUserMember && !currentUserMember.is_payer ? (
            <Pressable
              onPress={handleFinishToGroupOrHome}
              style={({ pressed }) => [
                styles.secondaryDoneLink,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryDoneText}>
                {groupName ? `Done · Back to ${groupName}` : 'Done · Back to Home'}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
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
    height: 52,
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
    ...Typography.headerTitle,
    flex: 1,
    marginHorizontal: 12,
    textAlign: 'center',
    color: ThemeColors.textOnPrimary,
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 22,
  },

  // Hero Summary Block
  heroBlock: {
    marginBottom: 22,
  },
  billTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    lineHeight: 28,
    color: ThemeColors.textPrimary,
  },
  billMeta: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textSecondary,
    marginTop: 3,
  },
  grandTotalText: {
    marginTop: 14,
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 30,
    color: ThemeColors.textPrimary,
  },
  grandTotalCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: 16,
    color: ThemeColors.textSecondary,
  },
  progressTrack: {
    marginTop: 12,
    height: 5,
    borderRadius: Radius.pill,
    backgroundColor: '#D0DCE8',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primary,
  },
  progressLabel: {
    ...Typography.caption,
    color: ThemeColors.textSecondary,
    marginTop: 6,
  },

  // Section Headers
  sectionTitle: {
    ...Typography.listTitle,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.textPrimary,
    marginBottom: 10,
  },
  breakdownHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  breakdownHint: {
    ...Typography.caption,
    color: ThemeColors.textMuted,
  },

  // White Rounded Card
  card: {
    backgroundColor: ThemeColors.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    elevation: 3,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
  },

  // Each Person Pays Rows
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
  },
  memberRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  memberRowSelected: {
    backgroundColor: ThemeColors.primarySoft,
  },
  rowPressed: {
    opacity: 0.75,
  },
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    ...Typography.listTitle,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textPrimary,
  },
  memberAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.body,
    color: ThemeColors.textPrimary,
  },
  smallCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: FontSizes.caption,
    color: ThemeColors.textSecondary,
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
  },

  // Card Footer Total Row
  cardTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
    marginTop: 8,
    paddingTop: 14,
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
  cardTotalLabel: {
    ...Typography.subtotalLabel,
    color: ThemeColors.textPrimary,
  },
  cardTotalAmount: {
    ...Typography.amountHighlight,
    fontFamily: FontFamilies.bold,
    color: ThemeColors.textPrimary,
  },
  totalCurrency: {
    fontFamily: FontFamilies.medium,
    fontSize: FontSizes.button,
    color: ThemeColors.textSecondary,
  },

  // Primary Action CTA
  primaryCta: {
    marginTop: 18,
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
  primaryCtaSettled: {
    backgroundColor: '#E1F5EA',
    borderWidth: 1,
    borderColor: '#A7DFC0',
    elevation: 1,
  },
  primaryCtaText: {
    ...Typography.buttonPrimary,
    color: ThemeColors.textOnPrimary,
  },
  primaryCtaSettledText: {
    color: ThemeColors.successText,
  },

  // Breakdown Lines
  breakdownLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  breakdownLabel: {
    ...Typography.inputText,
    fontFamily: FontFamilies.regular,
    color: ThemeColors.textSecondary,
  },
  breakdownAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.sectionTitle,
    color: ThemeColors.textPrimary,
  },
  discountNegativeText: {
    color: STATUS_PAID_GREEN,
  },
  subItemsList: {
    paddingLeft: 10,
    paddingRight: 4,
    paddingBottom: 6,
    gap: 4,
  },
  subItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  subItemName: {
    flex: 1,
    ...Typography.caption,
    color: ThemeColors.textMuted,
  },
  subItemPrice: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textSecondary,
  },

  // Pay-to Banner inside breakdown card
  payToBanner: {
    marginTop: 10,
    marginBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  payToBannerPayer: {
    backgroundColor: '#E3F6EC',
  },
  payToText: {
    flex: 1,
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.primaryDark,
  },
  payToTextPayer: {
    color: ThemeColors.successText,
  },

  // Secondary Done Link
  secondaryDoneLink: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 10,
  },
  secondaryDoneText: {
    ...Typography.sectionTitle,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.primary,
  },

  // Loading / Error States
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  errorIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: ThemeColors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: {
    ...Typography.subtotalLabel,
    color: ThemeColors.textPrimary,
  },
  stateSubtitle: {
    ...Typography.inputText,
    fontFamily: FontFamilies.regular,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 6,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.primary,
  },
  retryButtonText: {
    ...Typography.buttonPrimary,
    color: ThemeColors.textOnPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
