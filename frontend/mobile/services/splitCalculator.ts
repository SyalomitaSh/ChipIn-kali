import type {
  ItemAssignment,
  TransactionItemRecord,
} from './transaction.service';

export type AllocatedItemShare = {
  user_id: string;
  share_portion: number;
  amount: number;
  /** Extra Rupiah (+1) added to this member by largest-remainder rounding, or 0 */
  rounding_delta: number;
};

export type MemberItemBreakdownEntry = {
  itemId: string;
  itemName: string;
  qty: number;
  itemLineTotal: number;
  amount: number;
  isShared: boolean;
  sharedMemberCount: number;
  sharePortion: number;
  totalPortions: number;
};

export type MemberAccumulatedSubtotal = {
  userId: string;
  itemSubtotal: number;
  itemCount: number;
  sharedItemCount: number;
  items: MemberItemBreakdownEntry[];
};

export type TransactionAccumulationSummary = {
  members: MemberAccumulatedSubtotal[];
  byUserId: Record<string, MemberAccumulatedSubtotal>;
  totalAssignedSubtotal: number;
  totalItemsSubtotal: number;
};

/**
 * Checks whether all assignments on an item have equal share_portion values
 * (the default equal split mode in BL-12).
 */
export function isEqualSplit(assignments: ItemAssignment[]): boolean {
  if (assignments.length <= 1) return true;
  const firstPortion = Math.max(1, Math.round(assignments[0].share_portion));
  return assignments.every(
    (a) => Math.max(1, Math.round(a.share_portion)) === firstPortion,
  );
}

/**
 * BL-12: Allocates an integer Rupiah `lineTotal` across `assignments` using
 * exact integer arithmetic + Largest Remainder Method (Hamilton method).
 *
 * Guarantees:
 * - Default equal split (all share_portion = 1) divides evenly.
 * - Any rounding remainder (e.g. Rp10.000 / 3 -> 3.334, 3.333, 3.333) is
 *   deterministically allocated so the sum of all shares ALWAYS equals `lineTotal`.
 * - Supports custom integer `share_portion` >= 1 (e.g. 2:1 ratio).
 */
export function allocateItemCost(
  lineTotal: number,
  assignments: ItemAssignment[],
): AllocatedItemShare[] {
  if (!assignments.length) return [];

  const safeTotal = Math.max(0, Math.round(lineTotal));

  const normalized = assignments.map((assignment, index) => ({
    index,
    user_id: assignment.user_id,
    share_portion:
      Number.isFinite(assignment.share_portion) && assignment.share_portion >= 1
        ? Math.round(assignment.share_portion)
        : 1,
  }));

  const totalPortions = normalized.reduce(
    (sum, entry) => sum + entry.share_portion,
    0,
  );

  if (totalPortions <= 0 || safeTotal === 0) {
    return normalized.map((entry) => ({
      user_id: entry.user_id,
      share_portion: entry.share_portion,
      amount: 0,
      rounding_delta: 0,
    }));
  }

  // Integer floor + exact numerator remainder for Hamilton largest-remainder allocation
  const baseRows = normalized.map((entry) => {
    const numerator = safeTotal * entry.share_portion;
    const baseAmount = Math.floor(numerator / totalPortions);
    const exactRemainder = numerator % totalPortions;

    return {
      ...entry,
      baseAmount,
      exactRemainder,
      extra: 0,
    };
  });

  const baseSum = baseRows.reduce((sum, row) => sum + row.baseAmount, 0);
  let remainingRupiah = safeTotal - baseSum;

  if (remainingRupiah > 0) {
    // Deterministic ranking: highest fractional remainder first, then original assignment order
    const ranked = [...baseRows].sort((a, b) => {
      if (b.exactRemainder !== a.exactRemainder) {
        return b.exactRemainder - a.exactRemainder;
      }
      return a.index - b.index;
    });

    for (let i = 0; i < remainingRupiah && i < ranked.length; i += 1) {
      ranked[i].extra += 1;
    }
  }

  return baseRows.map((row) => ({
    user_id: row.user_id,
    share_portion: row.share_portion,
    amount: row.baseAmount + row.extra,
    rounding_delta: row.extra,
  }));
}

/**
 * BL-12 AC #4: Accumulates every member's allocated shares across all items
 * (including multiple shared and individual items) into per-member subtotals.
 */
export function calculateMemberItemAccumulations(
  items: TransactionItemRecord[],
  orderedMemberIds: string[] = [],
): TransactionAccumulationSummary {
  const byUserId: Record<string, MemberAccumulatedSubtotal> = {};

  const ensureMember = (userId: string): MemberAccumulatedSubtotal => {
    if (!byUserId[userId]) {
      byUserId[userId] = {
        userId,
        itemSubtotal: 0,
        itemCount: 0,
        sharedItemCount: 0,
        items: [],
      };
    }
    return byUserId[userId];
  };

  let totalItemsSubtotal = 0;
  let totalAssignedSubtotal = 0;

  for (const item of items) {
    const lineTotal = Math.max(0, Math.round(item.line_total));
    totalItemsSubtotal += lineTotal;

    if (item.assignments.length === 0) continue;

    const shares = allocateItemCost(lineTotal, item.assignments);
    const totalPortions = shares.reduce((sum, s) => sum + s.share_portion, 0);
    const isShared = shares.length >= 2;

    for (const share of shares) {
      const bucket = ensureMember(share.user_id);
      bucket.itemSubtotal += share.amount;
      bucket.itemCount += 1;
      if (isShared) {
        bucket.sharedItemCount += 1;
      }
      bucket.items.push({
        itemId: item.id,
        itemName: item.name,
        qty: item.qty,
        itemLineTotal: lineTotal,
        amount: share.amount,
        isShared,
        sharedMemberCount: shares.length,
        sharePortion: share.share_portion,
        totalPortions,
      });
      totalAssignedSubtotal += share.amount;
    }
  }

  // Order members consistently using the group's member ordering, followed by any remaining IDs
  const ordered: MemberAccumulatedSubtotal[] = [];
  const seen = new Set<string>();

  for (const uid of orderedMemberIds) {
    if (byUserId[uid]) {
      ordered.push(byUserId[uid]);
      seen.add(uid);
    }
  }

  for (const entry of Object.values(byUserId)) {
    if (!seen.has(entry.userId)) {
      ordered.push(entry);
    }
  }

  return {
    members: ordered,
    byUserId,
    totalAssignedSubtotal,
    totalItemsSubtotal,
  };
}
