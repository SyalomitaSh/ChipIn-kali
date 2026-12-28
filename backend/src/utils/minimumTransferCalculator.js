const INCLUDED_TRANSACTION_STATUSES = new Set(['confirmed', 'settled']);
const MAX_OPTIMAL_MEMBERS = 16;

function assertAmount(value, fieldName, { allowZero = true } = {}) {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1)) {
    throw new TypeError(
      `${fieldName} harus berupa bilangan bulat Rupiah ${allowZero ? '>= 0' : '> 0'}`,
    );
  }
}

function assertId(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${fieldName} wajib berupa string yang tidak kosong`);
  }
}

function buildGroupBalances({ members, transactions, member_bills, settlements = [] }) {
  if (!Array.isArray(members) || members.length === 0) {
    throw new TypeError('members harus berupa array yang tidak kosong');
  }
  if (!Array.isArray(transactions)) {
    throw new TypeError('transactions harus berupa array');
  }
  if (!Array.isArray(member_bills)) {
    throw new TypeError('member_bills harus berupa array');
  }
  if (!Array.isArray(settlements)) {
    throw new TypeError('settlements harus berupa array');
  }

  const memberIds = new Set();
  const balances = new Map();

  members.forEach((member, index) => {
    if (!member || typeof member !== 'object' || Array.isArray(member)) {
      throw new TypeError(`members[${index}] harus berupa object`);
    }
    assertId(member.user_id, `members[${index}].user_id`);
    if (memberIds.has(member.user_id)) {
      throw new TypeError(`user_id anggota duplikat: ${member.user_id}`);
    }
    memberIds.add(member.user_id);
    balances.set(member.user_id, 0);
  });

  const includedTransactions = new Map();
  transactions.forEach((transaction, index) => {
    if (!transaction || typeof transaction !== 'object' || Array.isArray(transaction)) {
      throw new TypeError(`transactions[${index}] harus berupa object`);
    }
    assertId(transaction.id, `transactions[${index}].id`);
    assertId(transaction.created_by, `transactions[${index}].created_by`);
    if (!memberIds.has(transaction.created_by)) {
      throw new RangeError(
        `transactions[${index}].created_by bukan anggota grup`,
      );
    }
    assertAmount(transaction.total_amount, `transactions[${index}].total_amount`);

    if (includedTransactions.has(transaction.id)) {
      throw new TypeError(`transaction id duplikat: ${transaction.id}`);
    }

    if (INCLUDED_TRANSACTION_STATUSES.has(transaction.status)) {
      includedTransactions.set(transaction.id, transaction);
      balances.set(
        transaction.created_by,
        balances.get(transaction.created_by) + transaction.total_amount,
      );
      if (!Number.isSafeInteger(balances.get(transaction.created_by))) {
        throw new RangeError('Saldo anggota melebihi batas angka aman');
      }
    }
  });

  const billTotals = new Map();
  member_bills.forEach((bill, index) => {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill)) {
      throw new TypeError(`member_bills[${index}] harus berupa object`);
    }
    assertId(bill.transaction_id, `member_bills[${index}].transaction_id`);
    assertId(bill.user_id, `member_bills[${index}].user_id`);
    assertAmount(bill.total_amount, `member_bills[${index}].total_amount`);

    // Draft, processing, and cancelled transactions do not affect group balances.
    if (!includedTransactions.has(bill.transaction_id)) return;

    if (!memberIds.has(bill.user_id)) {
      throw new RangeError(`member_bills[${index}].user_id bukan anggota grup`);
    }

    const transactionBills =
      billTotals.get(bill.transaction_id) ?? { total: 0, count: 0 };
    transactionBills.total += bill.total_amount;
    transactionBills.count += 1;
    if (!Number.isSafeInteger(transactionBills.total)) {
      throw new RangeError('Total member bills melebihi batas angka aman');
    }
    billTotals.set(bill.transaction_id, transactionBills);

    balances.set(
      bill.user_id,
      balances.get(bill.user_id) - bill.total_amount,
    );
    if (!Number.isSafeInteger(balances.get(bill.user_id))) {
      throw new RangeError('Saldo anggota melebihi batas angka aman');
    }
  });

  for (const [transactionId, transaction] of includedTransactions) {
    const billTotal = billTotals.get(transactionId)?.total ?? 0;
    if (billTotal !== transaction.total_amount) {
      throw new RangeError(
        `Total member_bills untuk transaksi ${transactionId} (${billTotal}) tidak sama dengan total transaksi (${transaction.total_amount})`,
      );
    }
  }

  settlements.forEach((settlement, index) => {
    if (!settlement || typeof settlement !== 'object' || Array.isArray(settlement)) {
      throw new TypeError(`settlements[${index}] harus berupa object`);
    }
    assertId(settlement.transaction_id, `settlements[${index}].transaction_id`);
    assertId(settlement.from_user_id, `settlements[${index}].from_user_id`);
    assertId(settlement.to_user_id, `settlements[${index}].to_user_id`);
    assertAmount(settlement.amount, `settlements[${index}].amount`, { allowZero: false });

    if (settlement.from_user_id === settlement.to_user_id) {
      throw new RangeError(`settlements[${index}] tidak boleh transfer ke diri sendiri`);
    }
    if (!memberIds.has(settlement.from_user_id) || !memberIds.has(settlement.to_user_id)) {
      throw new RangeError(`settlements[${index}] melibatkan user di luar grup`);
    }
    if (
      settlement.status !== 'confirmed' ||
      !includedTransactions.has(settlement.transaction_id)
    ) {
      return;
    }

    // A confirmed transfer reduces the payer's debt and the receiver's credit.
    balances.set(
      settlement.from_user_id,
      balances.get(settlement.from_user_id) + settlement.amount,
    );
    balances.set(
      settlement.to_user_id,
      balances.get(settlement.to_user_id) - settlement.amount,
    );
    if (
      !Number.isSafeInteger(balances.get(settlement.from_user_id)) ||
      !Number.isSafeInteger(balances.get(settlement.to_user_id))
    ) {
      throw new RangeError('Saldo setelah settlement melebihi batas angka aman');
    }
  });

  const balanceEntries = [...balances.entries()].map(([user_id, balance]) => ({
    user_id,
    balance,
  }));
  const balanceSum = balanceEntries.reduce((sum, entry) => sum + entry.balance, 0);

  if (!Number.isSafeInteger(balanceSum) || balanceSum !== 0) {
    throw new RangeError(
      'Saldo grup tidak seimbang. Periksa total transaksi, member bills, dan settlement.',
    );
  }

  return balanceEntries;
}

/**
 * Finds a globally minimum set of transfers by partitioning non-zero balances
 * into the maximum number of zero-sum groups. For n non-zero members,
 * the minimum number of transfers is n - number_of_zero_sum_groups.
 *
 * Exact subset DP is exponential. This implementation intentionally caps
 * non-zero balances at 16 to keep execution bounded for the expected group size.
 */
function generateOptimalTransfers(balanceEntries) {
  const nonZero = balanceEntries
    .filter((entry) => entry.balance !== 0)
    .map((entry) => ({ ...entry }));

  if (nonZero.length > MAX_OPTIMAL_MEMBERS) {
    throw new RangeError(
      `Optimal transfer hanya mendukung maksimal ${MAX_OPTIMAL_MEMBERS} anggota dengan saldo non-zero`,
    );
  }
  if (nonZero.length === 0) return [];

  const n = nonZero.length;
  const size = 1 << n;
  const subsetSums = new Array(size).fill(0);

  for (let mask = 1; mask < size; mask += 1) {
    const bit = mask & -mask;
    const index = 31 - Math.clz32(bit);
    subsetSums[mask] =
      subsetSums[mask ^ bit] + nonZero[index].balance;
  }

  // dp[mask] = maximum number of zero-sum groups partitioning mask.
  // Each chosen subset contains the lowest set bit to avoid duplicate partitions.
  const dp = new Int16Array(size);
  const choice = new Int32Array(size);
  dp.fill(-1);
  dp[0] = 0;

  for (let mask = 1; mask < size; mask += 1) {
    const anchor = mask & -mask;
    for (let subset = mask; subset > 0; subset = (subset - 1) & mask) {
      if ((subset & anchor) === 0 || subsetSums[subset] !== 0) continue;
      const rest = mask ^ subset;
      if (dp[rest] < 0) continue;

      const candidate = dp[rest] + 1;
      if (candidate > dp[mask]) {
        dp[mask] = candidate;
        choice[mask] = subset;
      }
    }
  }

  const fullMask = size - 1;
  if (dp[fullMask] < 0) {
    throw new Error('Tidak dapat menemukan kombinasi transfer yang valid');
  }

  const groups = [];
  let remaining = fullMask;
  while (remaining !== 0) {
    const subset = choice[remaining];
    if (subset === 0) {
      throw new Error('Gagal merekonstruksi kelompok saldo optimal');
    }
    groups.push(
      nonZero.filter((_, index) => (subset & (1 << index)) !== 0),
    );
    remaining ^= subset;
  }

  const transfers = [];
  for (const group of groups) {
    const debtors = group
      .filter((entry) => entry.balance < 0)
      .map((entry) => ({ user_id: entry.user_id, remaining: -entry.balance }));
    const creditors = group
      .filter((entry) => entry.balance > 0)
      .map((entry) => ({ user_id: entry.user_id, remaining: entry.balance }));

    let debtorIndex = 0;
    let creditorIndex = 0;

    while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
      const debtor = debtors[debtorIndex];
      const creditor = creditors[creditorIndex];
      const amount = Math.min(debtor.remaining, creditor.remaining);

      transfers.push({
        from_user_id: debtor.user_id,
        to_user_id: creditor.user_id,
        amount,
      });

      debtor.remaining -= amount;
      creditor.remaining -= amount;

      if (debtor.remaining === 0) debtorIndex += 1;
      if (creditor.remaining === 0) creditorIndex += 1;
    }
  }

  return transfers;
}

export function calculateMinimumGroupTransfers({
  members,
  transactions,
  member_bills,
  settlements = [],
}) {
  const balances = buildGroupBalances({
    members,
    transactions,
    member_bills,
    settlements,
  });
  const transfers = generateOptimalTransfers(balances);

  return {
    balances,
    transfers,
    total_transfer_amount: transfers.reduce(
      (sum, transfer) => sum + transfer.amount,
      0,
    ),
    transfer_count: transfers.length,
    algorithm: 'optimal_subset_dp',
  };
}
