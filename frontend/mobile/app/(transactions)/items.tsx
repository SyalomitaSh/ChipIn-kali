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
  FontSizes,
  Radius,
  Spacing,
  ThemeColors,
  Typography,
} from '@/constants/theme';
import {
  formatRupiahAmount,
  getLocalTransactionDraft,
  saveLocalTransactionItems,
  type ItemDiscountType,
  type TransactionItemRecord,
} from '@/services/transaction.service';

const SCREEN_BG = '#EDF3F9';
const FIELD_BG = '#EEF2F6';
const ERROR_COLOR = '#C62828';
const DISABLED_CTA_BG = '#AAB5C1';
const DISCOUNT_GREEN = '#1A8A4E';
const DISCOUNT_GREEN_SOFT = '#DCF5E7';
const MAX_ITEM_NAME_LENGTH = 100;

type AppliedDiscount = {
  type: ItemDiscountType;
  value: number; // Rupiah amount (for 'rp') or integer 1-100 (for 'percent')
};

type EditableItemRow = {
  localId: string;
  name: string;
  qtyText: string;
  priceText: string;
  // 3-state per-item discount matching Figma BL-11 Images #3-#7:
  // State 1: !isEditingDiscount && !appliedDiscount -> "+ Add Discount" chip
  // State 2: isEditingDiscount -> [Rp | %] [input] [✓] [×]
  // State 3: !isEditingDiscount && appliedDiscount -> green "- Rp 5.000" badge
  isEditingDiscount: boolean;
  draftDiscountType: ItemDiscountType;
  draftDiscountText: string;
  draftDiscountTouched: boolean;
  appliedDiscount: AppliedDiscount | null;
  touched: {
    name: boolean;
    qty: boolean;
    price: boolean;
  };
};

type DiscountDraftValidation = {
  error: string | null;
  parsedValue: number | null;
  computedRupiah: number;
  canConfirm: boolean;
};

type RowValidationResult = {
  nameError: string | null;
  qtyError: string | null;
  priceError: string | null;
  appliedDiscountError: string | null;
  draftDiscount: DiscountDraftValidation;
  parsedQty: number | null;
  parsedPrice: number | null;
  grossTotal: number;
  appliedDiscountRupiah: number;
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
    isEditingDiscount: false,
    draftDiscountType: 'rp',
    draftDiscountText: '',
    draftDiscountTouched: false,
    appliedDiscount: null,
    touched: {
      name: false,
      qty: false,
      price: false,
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

function computeDiscountRupiah(
  grossTotal: number,
  discount: AppliedDiscount | null,
): number {
  if (!discount || grossTotal <= 0) return 0;
  if (discount.type === 'percent') {
    return Math.round((grossTotal * discount.value) / 100);
  }
  return discount.value;
}

function validateDiscountDraft(
  type: ItemDiscountType,
  rawText: string,
  grossTotal: number,
): DiscountDraftValidation {
  const trimmed = rawText.trim();

  if (!trimmed) {
    return {
      error: 'Discount value is required',
      parsedValue: null,
      computedRupiah: 0,
      canConfirm: false,
    };
  }

  if (trimmed.startsWith('-')) {
    return {
      error: 'Discount cannot be negative',
      parsedValue: null,
      computedRupiah: 0,
      canConfirm: false,
    };
  }

  if (type === 'percent') {
    if (!/^\d+$/.test(trimmed)) {
      return {
        error: 'Discount percentage must be a whole number',
        parsedValue: null,
        computedRupiah: 0,
        canConfirm: false,
      };
    }

    const pct = Number(trimmed);
    // Strict > 0 validation: 0 cannot be applied as a discount
    if (!Number.isSafeInteger(pct) || pct <= 0) {
      return {
        error: 'Discount must be greater than 0',
        parsedValue: null,
        computedRupiah: 0,
        canConfirm: false,
      };
    }

    if (pct > 100) {
      return {
        error: 'Discount percentage cannot exceed 100%',
        parsedValue: null,
        computedRupiah: 0,
        canConfirm: false,
      };
    }

    if (grossTotal <= 0) {
      return {
        error: 'Enter item price first before applying discount',
        parsedValue: pct,
        computedRupiah: 0,
        canConfirm: false,
      };
    }

    const computedRupiah = Math.round((grossTotal * pct) / 100);
    if (computedRupiah <= 0) {
      return {
        error: 'Discount amount must be at least Rp 1',
        parsedValue: pct,
        computedRupiah: 0,
        canConfirm: false,
      };
    }

    return {
      error: null,
      parsedValue: pct,
      computedRupiah,
      canConfirm: true,
    };
  }

  // Mode: 'rp'
  const parsedRp = parseFormattedRupiah(trimmed);
  if (parsedRp === null) {
    return {
      error: 'Discount must contain whole numbers only',
      parsedValue: null,
      computedRupiah: 0,
      canConfirm: false,
    };
  }

  // Strict > 0 validation: 0 cannot be applied as a discount
  if (parsedRp <= 0) {
    return {
      error: 'Discount must be greater than 0',
      parsedValue: null,
      computedRupiah: 0,
      canConfirm: false,
    };
  }

  if (grossTotal <= 0) {
    return {
      error: 'Enter item price first before applying discount',
      parsedValue: parsedRp,
      computedRupiah: 0,
      canConfirm: false,
    };
  }

  if (parsedRp > grossTotal) {
    return {
      error: 'Discount cannot exceed item total',
      parsedValue: parsedRp,
      computedRupiah: 0,
      canConfirm: false,
    };
  }

  return {
    error: null,
    parsedValue: parsedRp,
    computedRupiah: parsedRp,
    canConfirm: true,
  };
}

function recordToEditableRow(record: TransactionItemRecord): EditableItemRow {
  const hasDiscount = record.item_discount > 0;
  const discountType: ItemDiscountType = record.item_discount_type ?? 'rp';
  const discountValue =
    record.item_discount_value && record.item_discount_value > 0
      ? record.item_discount_value
      : record.item_discount;

  return {
    localId: record.id,
    name: record.name,
    qtyText: String(record.qty),
    priceText: formatRupiahAmount(record.unit_price),
    isEditingDiscount: false,
    draftDiscountType: discountType,
    draftDiscountText: '',
    draftDiscountTouched: false,
    appliedDiscount: hasDiscount
      ? { type: discountType, value: discountValue }
      : null,
    touched: {
      name: false,
      qty: false,
      price: false,
    },
  };
}

function validateItemRow(row: EditableItemRow): RowValidationResult {
  const trimmedName = row.name.trim();
  const trimmedQty = row.qtyText.trim();
  const trimmedPrice = row.priceText.trim();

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

  // 4. Draft discount validation (while editor is open)
  const draftDiscount = row.isEditingDiscount
    ? validateDiscountDraft(
        row.draftDiscountType,
        row.draftDiscountText,
        grossTotal,
      )
    : {
        error: null,
        parsedValue: null,
        computedRupiah: 0,
        canConfirm: false,
      };

  // 5. Applied discount consistency check (e.g., if price was lowered after applying Rp discount)
  let appliedDiscountError: string | null = null;
  const appliedDiscountRupiah = row.isEditingDiscount
    ? 0
    : computeDiscountRupiah(grossTotal, row.appliedDiscount);

  if (!row.isEditingDiscount && row.appliedDiscount) {
    if (
      row.appliedDiscount.type === 'rp' &&
      grossTotal > 0 &&
      row.appliedDiscount.value > grossTotal
    ) {
      appliedDiscountError =
        'Applied discount exceeds item total. Tap the badge to adjust.';
    }
  }

  const netTotal = Math.max(0, grossTotal - appliedDiscountRupiah);
  const isValid =
    nameError === null &&
    qtyError === null &&
    priceError === null &&
    appliedDiscountError === null &&
    (!row.isEditingDiscount || draftDiscount.error === null) &&
    parsedQty !== null &&
    parsedPrice !== null;

  return {
    nameError,
    qtyError,
    priceError,
    appliedDiscountError,
    draftDiscount,
    parsedQty,
    parsedPrice,
    grossTotal,
    appliedDiscountRupiah,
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

  const groupId =
    getFirstParam(params.groupId).trim() || existingDraft?.group_id || null;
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

  const { subtotal, allRowsValid } = useMemo(() => {
    let runningSubtotal = 0;
    let validAll = rows.length > 0;

    for (const v of validations) {
      runningSubtotal += v.netTotal;
      if (!v.isValid) {
        validAll = false;
      }
    }

    return {
      subtotal: runningSubtotal,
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

  const handleOpenDiscountEditor = (row: EditableItemRow) => {
    const type: ItemDiscountType = row.appliedDiscount?.type ?? 'rp';
    const initialText = row.appliedDiscount
      ? type === 'rp'
        ? formatRupiahAmount(row.appliedDiscount.value)
        : String(row.appliedDiscount.value)
      : '';

    updateRow(row.localId, (prev) => ({
      ...prev,
      isEditingDiscount: true,
      draftDiscountType: type,
      draftDiscountText: initialText,
      draftDiscountTouched: false,
    }));
  };

  const handleSwitchDiscountType = (
    localId: string,
    nextType: ItemDiscountType,
  ) => {
    updateRow(localId, (prev) => {
      if (prev.draftDiscountType === nextType) return prev;
      return {
        ...prev,
        draftDiscountType: nextType,
        draftDiscountText: '',
        draftDiscountTouched: false,
      };
    });
  };

  const handleConfirmDiscount = (
    row: EditableItemRow,
    validation: RowValidationResult,
  ) => {
    Keyboard.dismiss();

    if (!validation.draftDiscount.canConfirm || !validation.draftDiscount.parsedValue) {
      updateRow(row.localId, (prev) => ({
        ...prev,
        draftDiscountTouched: true,
      }));
      return;
    }

    updateRow(row.localId, (prev) => ({
      ...prev,
      isEditingDiscount: false,
      draftDiscountText: '',
      draftDiscountTouched: false,
      appliedDiscount: {
        type: prev.draftDiscountType,
        value: validation.draftDiscount.parsedValue!,
      },
    }));
  };

  const handleCancelOrRemoveDiscount = (localId: string) => {
    updateRow(localId, (prev) => ({
      ...prev,
      isEditingDiscount: false,
      draftDiscountText: '',
      draftDiscountTouched: false,
      appliedDiscount: null,
    }));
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

    const hasOpenUnconfirmedEditor = rows.some((r) => r.isEditingDiscount);
    if (hasOpenUnconfirmedEditor) {
      Alert.alert(
        'Finish Discount Edit',
        'Tap the checkmark (✓) to apply the item discount or (×) to cancel before continuing.',
      );
      return;
    }

    if (!allRowsValid) {
      return;
    }

    const latestDraft = getLocalTransactionDraft(transactionId);
    const existingItemMap = new Map(
      (latestDraft?.items ?? []).map((item) => [item.id, item]),
    );

    const finalizedItems: TransactionItemRecord[] = rows.map((row, index) => {
      const result = validations[index];
      const existing = existingItemMap.get(row.localId);

      return {
        id: row.localId,
        name: row.name.trim(),
        qty: result.parsedQty!,
        unit_price: result.parsedPrice!,
        item_discount: result.appliedDiscountRupiah,
        item_discount_type: row.appliedDiscount?.type,
        item_discount_value: row.appliedDiscount?.value,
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

    router.push({
      pathname: '/(transactions)/assign',
      params: {
        transactionId,
        ...(groupId ? { groupId } : {}),
        ...(groupName ? { groupName } : {}),
        title: transactionTitle,
        ...(transactionDate ? { date: transactionDate } : {}),
        paidByUserId,
        ...(paidByName ? { paidByName } : {}),
      },
    });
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
                const showDraftDiscountError =
                  row.isEditingDiscount &&
                  (row.draftDiscountTouched || hasAttemptedSubmit) &&
                  Boolean(validation.draftDiscount.error);
                const showAppliedDiscountError = Boolean(
                  validation.appliedDiscountError,
                );

                const rowErrorMessages = [
                  showNameError ? validation.nameError : null,
                  showQtyError ? validation.qtyError : null,
                  showPriceError ? validation.priceError : null,
                  showDraftDiscountError ? validation.draftDiscount.error : null,
                  showAppliedDiscountError
                    ? validation.appliedDiscountError
                    : null,
                ].filter((msg): msg is string => Boolean(msg));

                const hasConfirmedDiscount =
                  !row.isEditingDiscount &&
                  row.appliedDiscount !== null &&
                  validation.appliedDiscountRupiah > 0;

                const appliedBadgeLabel =
                  row.appliedDiscount?.type === 'percent'
                    ? `- ${row.appliedDiscount.value}%`
                    : `- Rp ${formatRupiahAmount(validation.appliedDiscountRupiah)}`;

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

                    {/* Line 2: Qty × Price = Rp Gross (+ green -Rp Discount underneath when applied, matching Figma Image #7) */}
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
                        <Text
                          style={styles.lineTotalText}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          <Text style={styles.lineTotalCurrency}>Rp </Text>
                          {formatRupiahAmount(validation.grossTotal)}
                        </Text>

                        {hasConfirmedDiscount ? (
                          <Text
                            style={styles.lineDiscountRightText}
                            numberOfLines={1}
                          >
                            - Rp{' '}
                            {formatRupiahAmount(
                              validation.appliedDiscountRupiah,
                            )}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {/* Line 3: 3-State Per-Item Discount matching Figma BL-11 Images #3-#7 */}
                    {row.isEditingDiscount ? (
                      <View style={styles.discountEditorRow}>
                        {/* Segmented Rp | % Toggle */}
                        <View style={styles.discountModeTrack}>
                          <Pressable
                            onPress={() =>
                              handleSwitchDiscountType(row.localId, 'rp')
                            }
                            style={[
                              styles.discountModeTab,
                              row.draftDiscountType === 'rp' &&
                                styles.discountModeTabActive,
                            ]}
                            accessibilityRole="tab"
                            accessibilityState={{
                              selected: row.draftDiscountType === 'rp',
                            }}
                          >
                            <Text
                              style={[
                                styles.discountModeText,
                                row.draftDiscountType === 'rp' &&
                                  styles.discountModeTextActive,
                              ]}
                            >
                              Rp
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() =>
                              handleSwitchDiscountType(row.localId, 'percent')
                            }
                            style={[
                              styles.discountModeTab,
                              row.draftDiscountType === 'percent' &&
                                styles.discountModeTabActive,
                            ]}
                            accessibilityRole="tab"
                            accessibilityState={{
                              selected: row.draftDiscountType === 'percent',
                            }}
                          >
                            <Text
                              style={[
                                styles.discountModeText,
                                row.draftDiscountType === 'percent' &&
                                  styles.discountModeTextActive,
                              ]}
                            >
                              %
                            </Text>
                          </Pressable>
                        </View>

                        {/* Discount Value Input */}
                        <TextInput
                          value={row.draftDiscountText}
                          onChangeText={(text) =>
                            updateRow(row.localId, (prev) => ({
                              ...prev,
                              draftDiscountText:
                                prev.draftDiscountType === 'rp'
                                  ? formatRupiahInput(
                                      text,
                                      prev.draftDiscountText,
                                    )
                                  : text,
                              draftDiscountTouched: true,
                            }))
                          }
                          onBlur={() =>
                            updateRow(row.localId, (prev) => ({
                              ...prev,
                              draftDiscountTouched: true,
                            }))
                          }
                          placeholder={
                            row.draftDiscountType === 'percent' ? '10' : '5.000'
                          }
                          placeholderTextColor={ThemeColors.textPlaceholder}
                          keyboardType="numeric"
                          maxLength={
                            row.draftDiscountType === 'percent' ? 4 : 14
                          }
                          style={[
                            styles.discountValueInput,
                            showDraftDiscountError && styles.inputErrorBorder,
                          ]}
                          accessibilityLabel={`Item ${index + 1} discount value`}
                        />

                        {/* Confirm Checkmark Circle (grey when 0/invalid, brand blue when valid > 0) */}
                        <Pressable
                          onPress={() => handleConfirmDiscount(row, validation)}
                          style={({ pressed }) => [
                            styles.discountConfirmBtn,
                            !validation.draftDiscount.canConfirm &&
                              styles.discountConfirmBtnDisabled,
                            pressed && styles.pressed,
                          ]}
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityState={{
                            disabled: !validation.draftDiscount.canConfirm,
                          }}
                          accessibilityLabel={`Apply discount for item ${index + 1}`}
                        >
                          <Ionicons
                            name="checkmark"
                            size={17}
                            color="#FFFFFF"
                          />
                        </Pressable>

                        {/* Cancel / Remove × */}
                        <Pressable
                          onPress={() =>
                            handleCancelOrRemoveDiscount(row.localId)
                          }
                          style={({ pressed }) => [
                            styles.discountCancelBtn,
                            pressed && styles.pressed,
                          ]}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove discount for item ${index + 1}`}
                        >
                          <Ionicons
                            name="close"
                            size={18}
                            color={ThemeColors.textSecondary}
                          />
                        </Pressable>
                      </View>
                    ) : hasConfirmedDiscount ? (
                      /* State 3: Applied green pill badge (tap to edit) */
                      <Pressable
                        onPress={() => handleOpenDiscountEditor(row)}
                        style={({ pressed }) => [
                          styles.appliedDiscountPill,
                          pressed && styles.pressed,
                        ]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit applied discount ${appliedBadgeLabel}`}
                      >
                        <Ionicons
                          name="pricetag-outline"
                          size={12}
                          color={DISCOUNT_GREEN}
                        />
                        <Text style={styles.appliedDiscountPillText}>
                          {appliedBadgeLabel}
                        </Text>
                      </Pressable>
                    ) : (
                      /* State 1: Outlined "+ Add Discount" pill chip matching Figma Images #3 & #5 */
                      <Pressable
                        onPress={() => handleOpenDiscountEditor(row)}
                        style={({ pressed }) => [
                          styles.addDiscountChip,
                          pressed && styles.pressed,
                        ]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Add discount for item ${index + 1}`}
                      >
                        <Ionicons
                          name="pricetag-outline"
                          size={12}
                          color={ThemeColors.textSecondary}
                        />
                        <Text style={styles.addDiscountChipText}>
                          + Add Discount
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

          {/* Subtotal Row (matches Figma BL-11 (1) & (2)) */}
          <View style={styles.subtotalRow}>
            <Text style={styles.subtotalLabel}>Subtotal</Text>
            <Text style={styles.subtotalValue}>
              <Text style={styles.subtotalCurrency}>Rp </Text>
              {formatRupiahAmount(subtotal)}
            </Text>
          </View>

          {/* Approve & Continue Button */}
          <Pressable
            onPress={handleApproveAndContinue}
            style={({ pressed }) => [
              styles.approveButton,
              (!allRowsValid || rows.some((r) => r.isEditingDiscount)) &&
                styles.approveButtonInactive,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{
              disabled: !allRowsValid || rows.some((r) => r.isEditingDiscount),
            }}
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
    ...Typography.listTitle,
    color: ThemeColors.textPrimary,
  },
  emptyItemsSubtitle: {
    ...Typography.caption,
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
    ...Typography.inputText,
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
    width: 52,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 8,
    paddingVertical: 8,
    textAlign: 'center',
    ...Typography.inputText,
    fontFamily: FontFamilies.semiBold,
    color: ThemeColors.textPrimary,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  multiplySign: {
    ...Typography.sectionTitle,
    color: ThemeColors.textSecondary,
  },
  priceInput: {
    flex: 1,
    minWidth: 92,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 12,
    paddingVertical: 8,
    ...Typography.inputText,
    color: ThemeColors.textPrimary,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  lineTotalBlock: {
    minWidth: 82,
    maxWidth: 112,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 1,
  },
  lineTotalText: {
    fontFamily: FontFamilies.bold,
    fontSize: FontSizes.sectionTitle,
    color: ThemeColors.textPrimary,
  },
  lineTotalCurrency: {
    fontFamily: FontFamilies.regular,
    fontSize: FontSizes.caption,
    color: ThemeColors.textSecondary,
  },
  lineDiscountRightText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: FontSizes.caption,
    color: DISCOUNT_GREEN,
  },
  inputErrorBorder: {
    borderColor: ERROR_COLOR,
    backgroundColor: '#FFF8F8',
  },

  // 3-State Per-Item Discount (Figma BL-11 Images #3-#7)
  addDiscountChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: ThemeColors.surface,
  },
  addDiscountChipText: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textSecondary,
  },
  discountEditorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  discountModeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: FIELD_BG,
    borderRadius: Radius.pill,
    padding: 3,
  },
  discountModeTab: {
    minWidth: 34,
    height: 30,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  discountModeTabActive: {
    backgroundColor: ThemeColors.surface,
    elevation: 1,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  discountModeText: {
    ...Typography.caption,
    fontFamily: FontFamilies.medium,
    color: ThemeColors.textSecondary,
  },
  discountModeTextActive: {
    fontFamily: FontFamilies.bold,
    color: ThemeColors.primaryDark,
  },
  discountValueInput: {
    flex: 1,
    minWidth: 72,
    minHeight: 36,
    borderRadius: 12,
    backgroundColor: FIELD_BG,
    paddingHorizontal: 12,
    paddingVertical: 7,
    ...Typography.inputText,
    color: ThemeColors.textPrimary,
    borderWidth: 1.3,
    borderColor: 'transparent',
  },
  discountConfirmBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountConfirmBtnDisabled: {
    backgroundColor: DISABLED_CTA_BG,
  },
  discountCancelBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appliedDiscountPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: DISCOUNT_GREEN_SOFT,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  appliedDiscountPillText: {
    ...Typography.caption,
    fontFamily: FontFamilies.semiBold,
    color: DISCOUNT_GREEN,
  },

  // Inline Validation Messages
  rowErrorsWrap: {
    gap: 2,
    paddingLeft: 2,
  },
  rowErrorText: {
    ...Typography.errorText,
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
    ...Typography.listTitle,
    color: ThemeColors.textPrimary,
  },

  // Subtotal Row
  subtotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  subtotalLabel: {
    ...Typography.subtotalLabel,
    color: ThemeColors.textPrimary,
  },
  subtotalValue: {
    ...Typography.amountHighlight,
    fontFamily: FontFamilies.bold,
    color: ThemeColors.textPrimary,
  },
  subtotalCurrency: {
    fontFamily: FontFamilies.medium,
    fontSize: FontSizes.button,
    color: ThemeColors.textSecondary,
  },

  // CTA
  approveButton: {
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
  approveButtonInactive: {
    backgroundColor: DISABLED_CTA_BG,
    elevation: 2,
    shadowOpacity: 0.1,
  },
  approveButtonText: {
    ...Typography.buttonPrimary,
    color: ThemeColors.textOnPrimary,
  },
  pressed: {
    opacity: 0.78,
  },
});
