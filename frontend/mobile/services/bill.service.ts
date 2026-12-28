import { ApiError, authenticatedRequest } from './api';
import {
  calculateMemberItemAccumulations,
  type MemberItemBreakdownEntry,
} from './splitCalculator';
import type {
  CostSplitMethod,
  TransactionRecord,
} from './transaction.service';

export type BillMemberPaymentStatus = 'paid' | 'unpaid';

export type BillPayToTarget = {
  user_id: string;
  name: string;
};

export type BillLineItem = {
  id: string;
  name: string;
  qty: number;
  amount: number;
  isShared: boolean;
  sharedMemberCount?: number;
  sharePortion?: number;
  totalPortions?: number;
};

export type BillMemberSummary = {
  user_id: string;
  name: string;
  avatar_url: string | null;
  is_current_user: boolean;
  is_payer: boolean;
  own_items: BillLineItem[];
  shared_items: BillLineItem[];
  own_items_total: number;
  shared_items_total: number;
  tax: number;
  service_charge: number;
  shipping: number;
  /** Negative integer (or 0) reducing the member's bill per API contract */
  discount: number;
  total: number;
  pay_to: BillPayToTarget | null;
  payment_status: BillMemberPaymentStatus;
};

export type TransactionBillSummary = {
  transaction_id: string;
  title: string;
  group_id: string | null;
  group_name: string | null;
  date: string;
  paid_by_id: string;
  paid_by_name: string;
  subtotal: number;
  tax: number;
  service_charge: number;
  shipping: number;
  discount: number;
  total: number;
  rounding_adjustment: number;
  members: BillMemberSummary[];
  source: 'backend' | 'local';
};

export type BillMemberProfileLookup = {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  isCurrentUser?: boolean;
};

type TransactionBillApiResponse = {
  success?: boolean;
  data: {
    transaction_id: string | number;
    total: number;
    rounding_adjustment?: number;
    members: Array<{
      user_id: string | number;
      name: string;
      items?: Array<{ name: string; amount: number }>;
      tax?: number;
      service_charge?: number;
      shipping?: number;
      discount?: number;
      total: number;
      pay_to: { user_id: string | number; name: string } | null;
    }>;
  };
};

/**
 * Largest-remainder integer allocation for transaction-level charges (tax, service, shipping, discount)
 * matching backend integer Rupiah invariants (sum of member allocations === totalAmount).
 */
function allocateChargeAmount(
  totalAmount: number,
  memberWeights: Array<{ userId: string; weight: number }>,
  method: CostSplitMethod,
): Record<string, number> {
  const result: Record<string, number> = {};
  if (memberWeights.length === 0) return result;

  const safeTotal = Math.max(0, Math.round(totalAmount));
  if (safeTotal === 0) {
    for (const entry of memberWeights) {
      result[entry.userId] = 0;
    }
    return result;
  }

  const effectiveWeights = memberWeights.map((entry, index) => ({
    index,
    userId: entry.userId,
    weight: method === 'equal' ? 1 : Math.max(0, Math.round(entry.weight)),
  }));

  let totalWeight = effectiveWeights.reduce((sum, w) => sum + w.weight, 0);
  if (totalWeight <= 0) {
    // Fallback to equal split if all weights are 0
    for (const w of effectiveWeights) {
      w.weight = 1;
    }
    totalWeight = effectiveWeights.length;
  }

  const rows = effectiveWeights.map((entry) => {
    const numerator = safeTotal * entry.weight;
    const base = Math.floor(numerator / totalWeight);
    const remainder = numerator % totalWeight;
    return { ...entry, base, remainder, extra: 0 };
  });

  const baseSum = rows.reduce((sum, r) => sum + r.base, 0);
  const leftover = safeTotal - baseSum;

  if (leftover > 0) {
    const ranked = [...rows].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      return a.index - b.index;
    });
    for (let i = 0; i < leftover && i < ranked.length; i += 1) {
      ranked[i].extra += 1;
    }
  }

  for (const row of rows) {
    result[row.userId] = row.base + row.extra;
  }
  return result;
}

function toBillLineItem(entry: MemberItemBreakdownEntry): BillLineItem {
  return {
    id: entry.itemId,
    name: entry.itemName,
    qty: entry.qty,
    amount: entry.amount,
    isShared: entry.isShared,
    sharedMemberCount: entry.sharedMemberCount,
    sharePortion: entry.sharePortion,
    totalPortions: entry.totalPortions,
  };
}

/**
 * Builds a complete, mathematically consistent Bill Summary (BL-16) from a TransactionRecord
 * and group member profiles. Guarantees:
 * - Each member's total = own_items + shared_items + tax + service_charge + shipping + discount (negative)
 * - Sum of all member totals === grand total (BL-16 AC #2 & US-05 invariant)
 */
export function buildLocalTransactionBill(params: {
  transaction: TransactionRecord;
  memberProfiles: BillMemberProfileLookup[];
  currentUserId?: string | null;
}): TransactionBillSummary {
  const { transaction, memberProfiles, currentUserId } = params;

  const profileMap = new Map<string, BillMemberProfileLookup>();
  for (const profile of memberProfiles) {
    profileMap.set(profile.userId, profile);
  }

  const orderedIds = memberProfiles.map((p) => p.userId);
  const accumulation = calculateMemberItemAccumulations(
    transaction.items,
    orderedIds,
  );

  const payerProfile = profileMap.get(transaction.paid_by);
  const payerName =
    transaction.paid_by_name?.trim() ||
    payerProfile?.name ||
    'Payer';

  const weights = accumulation.members.map((m) => ({
    userId: m.userId,
    weight: m.itemSubtotal,
  }));

  const taxMap = allocateChargeAmount(
    transaction.tax,
    weights,
    transaction.cost_split_method,
  );
  const serviceMap = allocateChargeAmount(
    transaction.service_charge,
    weights,
    transaction.cost_split_method,
  );
  const shippingMap = allocateChargeAmount(
    transaction.shipping,
    weights,
    transaction.cost_split_method,
  );
  const discountPositiveMap = allocateChargeAmount(
    transaction.discount,
    weights,
    transaction.cost_split_method,
  );

  const members: BillMemberSummary[] = accumulation.members.map((entry) => {
    const profile = profileMap.get(entry.userId);
    const isCurrentUser = Boolean(
      profile?.isCurrentUser || (currentUserId && entry.userId === currentUserId),
    );
    const isPayer = Boolean(
      transaction.paid_by && entry.userId === transaction.paid_by,
    );

    const ownItems = entry.items
      .filter((item) => !item.isShared)
      .map(toBillLineItem);
    const sharedItems = entry.items
      .filter((item) => item.isShared)
      .map(toBillLineItem);

    const ownTotal = ownItems.reduce((sum, item) => sum + item.amount, 0);
    const sharedTotal = sharedItems.reduce((sum, item) => sum + item.amount, 0);
    const memberTax = taxMap[entry.userId] ?? 0;
    const memberService = serviceMap[entry.userId] ?? 0;
    const memberShipping = shippingMap[entry.userId] ?? 0;
    const memberDiscountRaw = discountPositiveMap[entry.userId] ?? 0;
    const memberDiscount = memberDiscountRaw > 0 ? -memberDiscountRaw : 0;

    const rawTotal =
      ownTotal +
      sharedTotal +
      memberTax +
      memberService +
      memberShipping +
      memberDiscount;
    const memberTotal = Math.max(0, rawTotal);

    return {
      user_id: entry.userId,
      name:
        profile?.name ||
        (isPayer ? payerName : 'Member'),
      avatar_url: profile?.avatarUrl ?? null,
      is_current_user: isCurrentUser,
      is_payer: isPayer,
      own_items: ownItems,
      shared_items: sharedItems,
      own_items_total: ownTotal,
      shared_items_total: sharedTotal,
      tax: memberTax,
      service_charge: memberService,
      shipping: memberShipping,
      discount: memberDiscount,
      total: memberTotal,
      pay_to: isPayer
        ? null
        : transaction.paid_by
          ? { user_id: transaction.paid_by, name: payerName }
          : null,
      payment_status: isPayer ? 'paid' : 'unpaid',
    };
  });

  // Sort current user first (matching Figma BL-16 where "Geva (You)" is top), preserving relative order otherwise
  members.sort((a, b) => {
    if (a.is_current_user && !b.is_current_user) return -1;
    if (!a.is_current_user && b.is_current_user) return 1;
    return 0;
  });

  const grandTotal = members.reduce((sum, m) => sum + m.total, 0);

  return {
    transaction_id: transaction.id,
    title: transaction.title,
    group_id: transaction.group_id,
    group_name: transaction.group_name ?? null,
    date: transaction.date,
    paid_by_id: transaction.paid_by,
    paid_by_name: payerName,
    subtotal: accumulation.totalAssignedSubtotal,
    tax: transaction.tax,
    service_charge: transaction.service_charge,
    shipping: transaction.shipping,
    discount: transaction.discount,
    total: grandTotal,
    rounding_adjustment: 0,
    members,
    source: 'local',
  };
}

/**
 * BL-16 (Draft Contract): GET /api/transactions/:id/bill
 * Calls backend when a persisted server transaction ID exists; seamlessly falls back to
 * `buildLocalTransactionBill` when the transaction is a local draft or BE returns 404 NOT_FOUND.
 */
export async function fetchTransactionBill(params: {
  transaction: TransactionRecord;
  memberProfiles: BillMemberProfileLookup[];
  currentUserId?: string | null;
}): Promise<TransactionBillSummary> {
  const { transaction, memberProfiles, currentUserId } = params;

  const localFallback = buildLocalTransactionBill({
    transaction,
    memberProfiles,
    currentUserId,
  });

  // Local draft transactions have not been persisted on backend yet
  if (transaction.is_local_draft || transaction.id.startsWith('draft-')) {
    return localFallback;
  }

  try {
    const response = await authenticatedRequest<TransactionBillApiResponse>(
      `/transactions/${encodeURIComponent(transaction.id)}/bill`,
      { method: 'GET' },
    );

    const apiData = response.data;
    if (!apiData || !Array.isArray(apiData.members)) {
      return localFallback;
    }

    const localByUserId = new Map(
      localFallback.members.map((m) => [m.user_id, m]),
    );
    const profileMap = new Map(memberProfiles.map((p) => [p.userId, p]));

    const mergedMembers: BillMemberSummary[] = apiData.members.map((item) => {
      const uid = String(item.user_id);
      const localMember = localByUserId.get(uid);
      const profile = profileMap.get(uid);
      const isPayer = item.pay_to === null;
      const isCurrentUser = Boolean(
        profile?.isCurrentUser || (currentUserId && uid === currentUserId),
      );

      // Prefer local split own/shared categorization when available so Own Items vs Shared Items stay itemized
      const ownItems = localMember?.own_items ?? [];
      const sharedItems = localMember?.shared_items ?? [];
      const fallbackFlatItems: BillLineItem[] =
        ownItems.length === 0 && sharedItems.length === 0
          ? (item.items ?? []).map((it, idx) => ({
              id: `api-item-${idx}`,
              name: it.name,
              qty: 1,
              amount: it.amount,
              isShared: false,
            }))
          : [];

      const resolvedOwnItems =
        ownItems.length > 0 ? ownItems : fallbackFlatItems;
      const ownTotal = resolvedOwnItems.reduce((s, it) => s + it.amount, 0);
      const sharedTotal = sharedItems.reduce((s, it) => s + it.amount, 0);

      return {
        user_id: uid,
        name: item.name || profile?.name || 'Member',
        avatar_url: profile?.avatarUrl ?? null,
        is_current_user: isCurrentUser,
        is_payer: isPayer,
        own_items: resolvedOwnItems,
        shared_items: sharedItems,
        own_items_total: ownTotal,
        shared_items_total: sharedTotal,
        tax: item.tax ?? 0,
        service_charge: item.service_charge ?? 0,
        shipping: item.shipping ?? 0,
        discount: item.discount ?? 0,
        total: item.total,
        pay_to: item.pay_to
          ? { user_id: String(item.pay_to.user_id), name: item.pay_to.name }
          : null,
        payment_status: isPayer ? 'paid' : 'unpaid',
      };
    });

    mergedMembers.sort((a, b) => {
      if (a.is_current_user && !b.is_current_user) return -1;
      if (!a.is_current_user && b.is_current_user) return 1;
      return 0;
    });

    return {
      ...localFallback,
      transaction_id: String(apiData.transaction_id),
      total: apiData.total,
      rounding_adjustment: apiData.rounding_adjustment ?? 0,
      members: mergedMembers,
      source: 'backend',
    };
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === 'NOT_FOUND'
    ) {
      return localFallback;
    }
    throw error;
  }
}
