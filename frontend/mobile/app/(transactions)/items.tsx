import { type ComponentRef, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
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

import TransactionStepProgress from '@/components/transactions/TransactionStepProgress';
import {
  BrandGradient,
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import {
  formatRupiahAmount,
  getLocalTransactionDraft,
  saveLocalTransactionItems,
  type TransactionItemRecord,
} from '@/services/transaction.service';

const SCREEN_BG = '#EDF3F9';
const FIELD_BG = '#EEF2F6';
const ERROR_COLOR = '#C62828';
const DISABLED_CTA_BG = '#AAB5C1';
const MAX_ITEM_NAME_LENGTH = 100;

type EditableItemRow = {
  localId: string;
  name: string;
  qtyText: string;
  priceText: string;
  showDiscount: boolean;
  discountText: string;
  touched: {
    name: boolean;
    qty: boolean;
    price: boolean;
    discount: boolean;
  };
};

type RowValidationResult = {
  nameError: string | null;
  qtyError: string | null;
  priceError: string | null;
  discountError: string | null;
  parsedQty: number | null;
  parsedPrice: number | null;
  parsedDiscount: number;
  grossTotal: number;
  netTotal: number;
  isValid: boolean;
};

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function createEmptyRow(seed: number): EditableItemRow {
  return {
    localId: `item-${Date.now()}-${seed}`,
    name: '',
    qtyText: '1',
    priceText: '',
    showDiscount: false,
    discountText: '',
    touched: {
      name: false,
      qty: false,
      price: false,
      discount: false,
    },
  };
}

function formatRupiahInput(nextText: string, prevText: string): string {
  if (nextText === '') return '';

  const prevDots = (prevText.match(/\./g) ?? []).length;
  const nextDots = (nextText.match(/\./g) ?? []).length;

  const isPlainDigits = /^\d+$/.test(nextText);
  const isValidGroupedPaste = /^\d{1,3}(\.\d{3})+$/.test(nextText);
  const isEditingFormatted = /^[\d.]+$/.test(nextText) && nextDots <= prevDots;

  if (isPlainDigits || isValidGroupedPaste || isEditingFormatted) {
    const digitsOnly = nextText.replace(/\./g, '');
    if (!/^\d+$/.test(digitsOnly)) {
      return nextText;
    }
    const normalized = digitsOnly.replace(/^0+(?=\d)/, '');
    return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  // Keep invalid input (-500, 1.5, letters) untouched so validation shows an explicit error
  return nextText;
}

function parseFormattedRupiah(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed) && !/^\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed.replace(/\./g, ''));
  return Number.isSafeInteger(value) ? value : null;
}

function recordToEditableRow(record: TransactionItemRecord): EditableItemRow {
  return {
    localId: record.id,
    name: record.name,
    qtyText: String(record.qty),
    priceText: formatRupiahAmount(record.unit_price),
    showDiscount: record.item_discount > 0,
    discountText:
      record.item_discount > 0 ? formatRupiahAmount(record.item_discount) : '',
    touched: {
      name: false,
      qty: false,
      price: false,
      discount: false,
    },
  };
}

function validateItemRow(row: EditableItemRow): RowValidationResult {
  const trimmedName = row.name.trim();
  const trimmedQty = row.qtyText.trim();
  const trimmedPrice = row.priceText.trim();
  const trimmedDiscount = row.discountText.trim();

  // 1. Name (wajib, 1-100 chars)
  let nameError: string | null = null;
  if (!trimmedName) {
    nameError = 'Name is required';
  } else if (trimmedName.length > MAX_ITEM_NAME_LENGTH) {
    nameError = `Name must be at most ${MAX_ITEM_NAME_LENGTH} characters`;
  }

  // 2. Quantity (wajib, bilangan bulat >= 1)
  let qtyError: string | null = null;
  let parsedQty: number | null = null;
  if (!trimmedQty) {
    qtyError = 'Quantity is required';
  } else if (trimmedQty.startsWith('-')) {
    qtyError = 'Quantity cannot be negative';
  } else if (!/^\d+$/.test(trimmedQty)) {
    qtyError = 'Quantity must be a valid whole number';
  } else {
    const qtyNum = Number(trimmedQty);
    if (!Number.isSafeInteger(qtyNum) || qtyNum < 1) {
      qtyError = 'Quantity must be at least 1';
    } else {
      parsedQty = qtyNum;
    }
  }

  // 3. Unit price (wajib, angka > 0 per BL-11 AC #1 & #5)
  let priceError: string | null = null;
  let parsedPrice: number | null = null;
  if (!trimmedPrice) {
    priceError = 'Price is required';
  } else if (trimmedPrice.startsWith('-')) {
    priceError = 'Price cannot be negative';
  } else {
    const priceNum = parseFormattedRupiah(trimmedPrice);
    if (priceNum === null) {
      priceError = 'Price must contain whole numbers only';
    } else if (priceNum <= 0) {
      priceError = 'Price must be greater than 0';
    } else {
      parsedPrice = priceNum;
    }
  }

  const grossTotal =
    parsedQty !== null && parsedPrice !== null ? parsedQty * parsedPrice : 0;

  // 4. Optional per-item discount (angka >= 0, <= grossTotal)
  let discountError: string | null = null;
  let parsedDiscount = 0;
  if (row.showDiscount && trimmedDiscount !== '') {
    if (trimmedDiscount.startsWith('-')) {
      discountError = 'Item discount cannot be negative';
    } else {
      const discNum = parseFormattedRupiah(trimmedDiscount);
      if (discNum === null) {
        discountError = 'Item discount must contain whole numbers only';
      } else if (discNum < 0) {
        discountError = 'Invalid item discount';
      } else if (grossTotal > 0 && discNum > grossTotal) {
        discountError = 'Item discount cannot exceed item total';
      } else {
        parsedDiscount = discNum;
      }
    }
  }

  const netTotal = Math.max(0, grossTotal - parsedDiscount);
  const isValid =
    nameError === null &&
    qtyError === null &&
    priceError === null &&
    discountError === null &&
    parsedQty !== null &&
    parsedPrice !== null;

  return {
    nameError,
    qtyError,
    priceError,
    discountError,
    parsedQty,
    parsedPrice,
    parsedDiscount,
    grossTotal,
    netTotal,
    isValid,
  };
}

export default function TransactionItemsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const nextRowSeedRef = useRef(1);

  const params = useLocalSearchParams<{
    transactionId?: string | string[];
    mode?: string | string[];
    groupId?: string | string[];
    groupName?: string | string[];
    title?: string | string[];
    date?: string | string[];
    paidByUserId?: string | string[];
    paidByName?: string | string[];
  }>();

  const transactionId =
    getFirstParam(params.transactionId).trim() || `draft-${Date.now()}`;
  const modeParam = getFirstParam(params.mode).trim();
  const isCheckMode = modeParam === 'ocr';

  const existingDraft = useMemo(
    () => getLocalTransactionDraft(transactionId),
    [transactionId],
  );

  const groupId = getFirstParam(params.groupId).trim() || existingDraft?.group_id || null;
  const groupName =
    getFirstParam(params.groupName).trim() || existingDraft?.group_name || null;
  const transactionTitle =
    getFirstParam(params.title).trim() || existingDraft?.title || 'New Bill';
  const transactionDate =
    getFirstParam(params.date).trim() || existingDraft?.date || undefined;
  const paidByUserId =
    getFirstParam(params.paidByUserId).trim() || existingDraft?.paid_by || '';
  const paidByName =
    getFirstParam(params.paidByName).trim() || existingDraft?.paid_by_name || null;

  const [rows, setRows] = useState<EditableItemRow[]>(() => {
    if (existingDraft && existingDraft.items.length > 0) {
      return existingDraft.items.map(recordToEditableRow);
    }
    return [createEmptyRow(0)];
  });
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  const validations = useMemo(
    () => rows.map((row) => validateItemRow(row)),
    [rows],
  );

  const { subtotal, totalItemDiscount, allRowsValid } = useMemo(() => {
    let runningSubtotal = 0;
    let runningDiscount = 0;
    let validAll = rows.length > 0;

    for (const v of validations) {
      runningSubtotal += v.netTotal;
      runningDiscount += v.parsedDiscount;
      if (!v.isValid) {
        validAll = false;
      }
    }

    return {
      subtotal: runningSubtotal,
      totalItemDiscount: runningDiscount,
      allRowsValid: validAll,
    };
  }, [rows.length, validations]);

  const updateRow = (
    localId: string,
    updater: (prev: EditableItemRow) => EditableItemRow,
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.localId === localId ? updater(row) : row)),
    );
  };

  const handleAddItem = () => {
    const nextRow = createEmptyRow(nextRowSeedRef.current++);
    setRows((prev) => [...prev, nextRow]);
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 80);
  };

  const handleDeleteItem = (localId: string) => {
    setRows((prev) => prev.filter((row) => row.localId !== localId));
  };

  const handleApproveAndContinue = () => {
    Keyboard.dismiss();
    setHasAttemptedSubmit(true);

    if (rows.length === 0) {
      Alert.alert(
        'No Items Added',
        'Please add at least one item before continuing.',
      );
      return;
    }

    if (!allRowsValid) {
      return;
    }

    const existingItemMap = new Map(
      (existingDraft?.items ?? []).map((item) => [item.id, item]),
    );

    const finalizedItems: TransactionItemRecord[] = rows.map((row, index) => {
      const result = validations[index];
      const existing = existingItemMap.get(row.localId);

      return {
        id: row.localId,
        name: row.name.trim(),
        qty: result.parsedQty!,
        unit_price: result.parsedPrice!,
        item_discount: result.parsedDiscount,
        gross_total: result.grossTotal,
        line_total: result.netTotal,
        assignments: existing?.assignments ?? [],
      };
    });

    saveLocalTransactionItems(transactionId, finalizedItems, {
      groupId,
      groupName,
      title: transactionTitle,
      date: transactionDate,
      paidBy: paidByUserId,
      paidByName,
      inputMethod: isCheckMode ? 'ocr' : 'manual',
    });

    const discountSummary =
      totalItemDiscount > 0
        ? `\nItem discounts: -Rp ${formatRupiahAmount(totalItemDiscount)}`
        : '';

    Alert.alert(
      'Items Approved',
      `${finalizedItems.length} ${finalizedItems.length === 1 ? 'item' : 'items'} saved for "${transactionTitle}".${discountSummary}\nSubtotal: Rp ${formatRupiahAmount(subtotal)}\n\nNext step (BL-09: Assign members per item) will connect directly here.`,
    );
  };

  const headerContextLabel = groupName
    ? `${transactionTitle} · ${groupName}`
    : `${transactionTitle} · Personal bill`;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Brand Gradient Header matching Figma BL-11 (1) & (2) */}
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
            <Text style={styles.headerTitle}>
              {isCheckMode ? 'Check items' : 'Add items'}
            </Text>
            <View style={styles.contextPill}>
              <Text style={styles.contextPillText} numberOfLines={1}>
                {headerContextLabel}
              </Text>
            </View>
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </LinearGradient>

      {/* 4-Step Wizard Progress Bar (Step 1 active) */}
      <TransactionStepProgress currentStep={1} />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Main Items Card matching Figma BL-11 (1) & (2) */}
          <View style={styles.itemsCard}>
            {rows.length === 0 ? (
              <View style={styles.emptyItemsBox}>
                <Ionicons
                  name="receipt-outline"
                  size={26}
                  color={ThemeColors.textMuted}
                />
                <Text style={styles.emptyItemsTitle}>No items yet</Text>
                <Text style={styles.emptyItemsSubtitle}>
                  Tap "+ Add Item" below to start adding items for this bill.
                </Text>
              </View>
            ) : (
              rows.map((row, index) => {
                const validation = validations[index];
                const isLast = index === rows.length - 1;

                const showNameError =
                  (row.touched.name || hasAttemptedSubmit) &&
                  Boolean(validation.nameError);
                const showQtyError =
                  (row.touched.qty || hasAttemptedSubmit) &&
                  Boolean(validation.qtyError);
                const showPriceError =
                  (row.touched.price || hasAttemptedSubmit) &&
                  Boolean(validation.priceError);
                const showDiscountError =
                  row.showDiscount &&
                  (row.touched.discount || hasAttemptedSubmit) &&
                  Boolean(validation.discountError);

                const rowErrorMessages = [
                  showNameError ? validation.nameError : null,
                  showQtyError ? validation.qtyError : null,
                  showPriceError ? validation.priceError : null,
                  showDiscountError ? validation.discountError : null,
                ].filter((msg): msg is string => Boolean(msg));

                const hasDiscountApplied =
                  row.showDiscount &&
                  validation.parsedDiscount > 0 &&
                  !validation.discountError &&
                  validation.grossTotal > 0;

                return (
                  <View
                    key={row.localId}
                    style={[
                      styles.itemBlock,
                      !isLast && styles.itemBlockDivider,
                    ]}
                  >
                    {/* Line 1: Item Name Input + Delete (×) */}
                    <View style={styles.itemTopRow}>
                      <TextInput
                        value={row.name}
                        onChangeText={(text) =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            name: text,
                            touched: { ...prev.touched, name: true },
                          }))
                        }
                        onBlur={() =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            touched: { ...prev.touched, name: true },
                          }))
                        }
                        placeholder="Item Name"
                        placeholderTextColor={ThemeColors.textPlaceholder}
                        maxLength={MAX_ITEM_NAME_LENGTH}
                        style={[
                          styles.nameInput,
                          showNameError && styles.inputErrorBorder,
                        ]}
                        returnKeyType="next"
                        accessibilityLabel={`Item ${index + 1} name`}
                      />

                      <Pressable
                        onPress={() => handleDeleteItem(row.localId)}
                        style={({ pressed }) => [
                          styles.deleteButton,
                          pressed && styles.pressed,
                        ]}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete item ${index + 1}`}
                      >
                        <Ionicons
                          name="close"
                          size={19}
                          color={ThemeColors.textSecondary}
                        />
                      </Pressable>
                    </View>

                    {/* Line 2: Qty × Price = Rp Line Total */}
                    <View style={styles.itemBottomRow}>
                      <TextInput
                        value={row.qtyText}
                        onChangeText={(text) =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            qtyText: text,
                            touched: { ...prev.touched, qty: true },
                          }))
                        }
                        onBlur={() =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            touched: { ...prev.touched, qty: true },
                          }))
                        }
                        placeholder="1"
                        placeholderTextColor={ThemeColors.textPlaceholder}
                        keyboardType="numeric"
                        maxLength={5}
                        style={[
                          styles.qtyInput,
                          showQtyError && styles.inputErrorBorder,
                        ]}
                        accessibilityLabel={`Item ${index + 1} quantity`}
                      />

                      <Text style={styles.multiplySign}>×</Text>

                      <TextInput
                        value={row.priceText}
                        onChangeText={(text) =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            priceText: formatRupiahInput(text, prev.priceText),
                            touched: { ...prev.touched, price: true },
                          }))
                        }
                        onBlur={() =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            touched: { ...prev.touched, price: true },
                          }))
                        }
                        placeholder="Price"
                        placeholderTextColor={ThemeColors.textPlaceholder}
                        keyboardType="numeric"
                        maxLength={14}
                        style={[
                          styles.priceInput,
                          showPriceError && styles.inputErrorBorder,
                        ]}
                        accessibilityLabel={`Item ${index + 1} unit price`}
                      />

                      <View style={styles.lineTotalBlock}>
                        {hasDiscountApplied ? (
                          <Text
                            style={styles.strikethroughGross}
                            numberOfLines={1}
                          >
                            Rp {formatRupiahAmount(validation.grossTotal)}
                          </Text>
                        ) : null}
                        <Text
                          style={styles.lineTotalText}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          <Text style={styles.lineTotalCurrency}>Rp </Text>
                          {formatRupiahAmount(validation.netTotal)}
                        </Text>
                      </View>
                    </View>

                    {/* Optional Per-Item Discount Row (unobtrusive toggle until final UI design) */}
                    {row.showDiscount ? (
                      <View style={styles.discountRow}>
                        <View style={styles.discountLabelWrap}>
                          <Ionicons
                            name="pricetag-outline"
                            size={13}
                            color={ThemeColors.primaryMid}
                          />
                          <Text style={styles.discountLabel}>Item disc.</Text>
                        </View>

                        <View
                          style={[
                            styles.discountInputWrap,
                            showDiscountError && styles.inputErrorBorder,
                          ]}
                        >
                          <Text style={styles.discountPrefix}>-Rp</Text>
                          <TextInput
                            value={row.discountText}
                            onChangeText={(text) =>
                              updateRow(row.localId, (prev) => ({
                                ...prev,
                                discountText: formatRupiahInput(
                                  text,
                                  prev.discountText,
                                ),
                                touched: { ...prev.touched, discount: true },
                              }))
                            }
                            onBlur={() =>
                              updateRow(row.localId, (prev) => ({
                                ...prev,
                                touched: { ...prev.touched, discount: true },
                              }))
                            }
                            placeholder="0"
                            placeholderTextColor={ThemeColors.textPlaceholder}
                            keyboardType="numeric"
                            maxLength={14}
                            style={styles.discountInput}
                            accessibilityLabel={`Item ${index + 1} discount`}
                          />
                        </View>

                        <Pressable
                          onPress={() =>
                            updateRow(row.localId, (prev) => ({
                              ...prev,
                              showDiscount: false,
                              discountText: '',
                              touched: { ...prev.touched, discount: false },
                            }))
                          }
                          hitSlop={8}
                          style={({ pressed }) => [pressed && styles.pressed]}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove item ${index + 1} discount`}
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={18}
                            color={ThemeColors.textMuted}
                          />
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() =>
                          updateRow(row.localId, (prev) => ({
                            ...prev,
                            showDiscount: true,
                          }))
                        }
                        style={({ pressed }) => [
                          styles.addDiscountToggle,
                          pressed && styles.pressed,
                        ]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Add discount for item ${index + 1}`}
                      >
                        <Ionicons
                          name="pricetag-outline"
                          size={12}
                          color={ThemeColors.primaryMid}
                        />
                        <Text style={styles.addDiscountText}>
                          + Item discount
                        </Text>
                      </Pressable>
                    )}

                    {/* Inline Validation Errors (exact Figma BL-11 (1) styling) */}
                    {rowErrorMessages.length > 0 ? (
                      <View style={styles.rowErrorsWrap}>
                        {rowErrorMessages.map((msg) => (
                          <Text key={msg} style={styles.rowErrorText}>
                            {msg}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}

            {/* + Add Item Footer Row inside card */}
            <View style={styles.addItemFooter}>
              <Pressable
                onPress={handleAddItem}
                style={({ pressed }) => [
                  styles.addItemButton,
                  pressed && styles.pressed,
                ]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Add item"
              >
                <Ionicons
                  name="add"
                  size={17}
                  color={ThemeColors.textPrimary}
                />
                <Text style={styles.addItemText}>Add Item</Text>
              </Pressable>
            </View>
          </View>

          {/* Optional Item Discounts Summary (shown only when any item has discount) */}
          {totalItemDiscount > 0 ? (
            <View style={styles.discountSummaryRow}>
              <Text style={styles.discountSummaryLabel}>Item discounts</Text>
              <Text style={styles.discountSummaryValue}>
                -Rp {formatRupiahAmount(totalItemDiscount)}
              </Text>
            </View>
          ) : null}

          {/* Subtotal Row (matches Figma BL-11 (1) & (2)) */}
          <View style={styles.subtotalRow}>
            <Text style={styles.subtotalLabel}>Subtotal</Text>
            <Text style={styles.subtotalValue}>
              <Text style={styles.subtotalCurrency}>Rp </Text>
              {formatRupiahAmount(subtotal)}
            </Text>
          </View>

          {/* Approve & Continue Button (grey when invalid like BL-11 (1), brand blue when valid like BL-11 (2)) */}
          <Pressable
            onPress={handleApproveAndContinue}
            style={({ pressed }) => [
              styles.approveButton,
              !allRowsValid && styles.approveButtonInactive,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !allRowsValid }}
            accessibilityLabel="Approve and continue"
          >
            <Text style={styles.approveButtonText}>Approve & Continue</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 19,
    lineHeight: 24,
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
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 6,
  },

  // Items White Card
  itemsCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    elevation: 3,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
  },
  emptyItemsBox: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 12,
    gap: 6,
  },
  emptyItemsTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  emptyItemsSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  itemBlock: {
    paddingBottom: 14,
    marginBottom: 14,
    gap: 10,
  },
  itemBlockDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nameInput: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 13,
    paddingVertical: 9,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textPrimary,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  deleteButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyInput: {
    width: 54,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlign: 'center',
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.textPrimary,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  multiplySign: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.textSecondary,
  },
  priceInput: {
    flex: 1,
    minWidth: 96,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textPrimary,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  lineTotalBlock: {
    minWidth: 82,
    maxWidth: 112,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  strikethroughGross: {
    fontFamily: FontFamilies.regular,
    fontSize: 10,
    color: ThemeColors.textMuted,
    textDecorationLine: 'line-through',
  },
  lineTotalText: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
    color: ThemeColors.textPrimary,
  },
  lineTotalCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textSecondary,
  },
  inputErrorBorder: {
    borderColor: ERROR_COLOR,
    backgroundColor: '#FFF8F8',
  },

  // Optional Per-Item Discount
  addDiscountToggle: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  addDiscountText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.primaryMid,
  },
  discountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  discountLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 74,
  },
  discountLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.textSecondary,
  },
  discountInputWrap: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  discountPrefix: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.primaryMid,
  },
  discountInput: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textPrimary,
    paddingVertical: 6,
  },

  // Inline Validation Messages
  rowErrorsWrap: {
    gap: 2,
    paddingLeft: 2,
  },
  rowErrorText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    lineHeight: 15,
    color: ERROR_COLOR,
  },

  // + Add Item Footer
  addItemFooter: {
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
    paddingTop: 12,
  },
  addItemButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  addItemText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.textPrimary,
  },

  // Summary & Subtotal
  discountSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingHorizontal: 4,
  },
  discountSummaryLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textSecondary,
  },
  discountSummaryValue: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.primaryMid,
  },
  subtotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  subtotalLabel: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    color: ThemeColors.textPrimary,
  },
  subtotalValue: {
    fontFamily: FontFamilies.bold,
    fontSize: 20,
    color: ThemeColors.textPrimary,
  },
  subtotalCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    color: ThemeColors.textSecondary,
  },

  // CTA
  approveButton: {
    minHeight: 52,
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
  approveButtonInactive: {
    backgroundColor: DISABLED_CTA_BG,
    elevation: 2,
    shadowOpacity: 0.1,
  },
  approveButtonText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: ThemeColors.textOnPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
