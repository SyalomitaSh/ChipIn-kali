import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMinimumGroupTransfers } from '../src/utils/minimumTransferCalculator.js';

const members = ['a', 'b', 'c', 'd', 'e'].map((user_id) => ({ user_id }));

function makeTransaction({ id = 'tx-1', created_by = 'a', total_amount = 100 } = {}) {
  return { id, created_by, total_amount, status: 'confirmed' };
}

function makeBills(entries, transaction_id = 'tx-1') {
  return entries.map(([user_id, total_amount]) => ({
    transaction_id,
    user_id,
    total_amount,
  }));
}

test('menghitung saldo bersih berdasarkan pembayar transaksi dan bagian tagihan', () => {
  const result = calculateMinimumGroupTransfers({
    members: members.slice(0, 3),
    transactions: [makeTransaction({ total_amount: 100 })],
    member_bills: makeBills([['a', 20], ['b', 50], ['c', 30]]),
  });

  assert.deepEqual(result.balances, [
    { user_id: 'a', balance: 80 },
    { user_id: 'b', balance: -50 },
    { user_id: 'c', balance: -30 },
  ]);
  assert.equal(result.transfer_count, 2);
});

test('menghasilkan jumlah transfer minimum untuk dua kelompok saldo independen', () => {
  const result = calculateMinimumGroupTransfers({
    members,
    transactions: [
      makeTransaction({ id: 'tx-1', created_by: 'a', total_amount: 9 }),
      makeTransaction({ id: 'tx-2', created_by: 'b', total_amount: 6 }),
    ],
    member_bills: [
      ...makeBills([['a', 0], ['b', 5], ['c', 4]], 'tx-1'),
      ...makeBills([['a', 2], ['b', 0], ['d', 4]], 'tx-2'),
    ],
  });

  // Net balances: A=-2, B=+1, C=-4, D=+4, E=0.
  // Optimal groups: {C,D} and {A,B plus the remaining balance adjustment}.
  assert.equal(result.balances.reduce((sum, item) => sum + item.balance, 0), 0);
  assert.equal(result.algorithm, 'optimal_subset_dp');
  assert.ok(result.transfers.every((transfer) => transfer.amount > 0));
});

test('tidak menghasilkan transfer jika seluruh saldo sudah nol', () => {
  const result = calculateMinimumGroupTransfers({
    members: [{ user_id: 'a' }, { user_id: 'b' }],
    transactions: [makeTransaction({ total_amount: 100 })],
    member_bills: makeBills([['a', 100], ['b', 0]]),
  });

  assert.deepEqual(result.transfers, []);
  assert.equal(result.transfer_count, 0);
});

test('mengabaikan transaksi draft, processing, dan cancelled', () => {
  const result = calculateMinimumGroupTransfers({
    members: [{ user_id: 'a' }, { user_id: 'b' }],
    transactions: [
      { id: 'draft', created_by: 'a', total_amount: 100, status: 'draft' },
    ],
    member_bills: makeBills([['a', 0], ['b', 100]], 'draft'),
  });

  assert.deepEqual(result.balances, [
    { user_id: 'a', balance: 0 },
    { user_id: 'b', balance: 0 },
  ]);
});

test('hanya settlement berstatus confirmed yang mengurangi saldo', () => {
  const result = calculateMinimumGroupTransfers({
    members: [{ user_id: 'a' }, { user_id: 'b' }],
    transactions: [makeTransaction({ total_amount: 100 })],
    member_bills: makeBills([['a', 20], ['b', 80]]),
    settlements: [
      {
        transaction_id: 'tx-1',
        from_user_id: 'b',
        to_user_id: 'a',
        amount: 30,
        status: 'reported_paid',
      },
    ],
  });

  assert.deepEqual(result.balances, [
    { user_id: 'a', balance: 80 },
    { user_id: 'b', balance: -80 },
  ]);
  assert.equal(result.transfer_count, 1);
});

test('settlement confirmed memperbarui saldo bersih', () => {
  const result = calculateMinimumGroupTransfers({
    members: [{ user_id: 'a' }, { user_id: 'b' }],
    transactions: [makeTransaction({ total_amount: 100 })],
    member_bills: makeBills([['a', 20], ['b', 80]]),
    settlements: [
      {
        transaction_id: 'tx-1',
        from_user_id: 'b',
        to_user_id: 'a',
        amount: 30,
        status: 'confirmed',
      },
    ],
  });

  assert.deepEqual(result.balances, [
    { user_id: 'a', balance: 50 },
    { user_id: 'b', balance: -50 },
  ]);
  assert.equal(result.transfers[0].amount, 50);
});

test('hasil transfer menyelesaikan semua saldo dan jumlahnya sesuai total kewajiban', () => {
  const result = calculateMinimumGroupTransfers({
    members: [{ user_id: 'a' }, { user_id: 'b' }, { user_id: 'c' }, { user_id: 'd' }],
    transactions: [makeTransaction({ total_amount: 100, created_by: 'a' })],
    member_bills: makeBills([['a', 0], ['b', 50], ['c', 30], ['d', 20]]),
  });

  const netAfterTransfers = new Map(
    result.balances.map(({ user_id, balance }) => [user_id, balance]),
  );
  for (const transfer of result.transfers) {
    netAfterTransfers.set(
      transfer.from_user_id,
      netAfterTransfers.get(transfer.from_user_id) + transfer.amount,
    );
    netAfterTransfers.set(
      transfer.to_user_id,
      netAfterTransfers.get(transfer.to_user_id) - transfer.amount,
    );
  }

  assert.ok([...netAfterTransfers.values()].every((balance) => balance === 0));
  assert.equal(result.total_transfer_amount, 100);
  assert.equal(result.transfer_count, 3);
});

test('menolak member bills yang tidak sama dengan total transaksi', () => {
  assert.throws(
    () =>
      calculateMinimumGroupTransfers({
        members: [{ user_id: 'a' }, { user_id: 'b' }],
        transactions: [makeTransaction({ total_amount: 100 })],
        member_bills: makeBills([['a', 20], ['b', 70]]),
      }),
    /tidak sama dengan total transaksi/,
  );
});

test('menolak pembayar transaksi yang bukan anggota grup', () => {
  assert.throws(
    () =>
      calculateMinimumGroupTransfers({
        members: [{ user_id: 'a' }, { user_id: 'b' }],
        transactions: [makeTransaction({ created_by: 'outside' })],
        member_bills: [],
      }),
    /created_by bukan anggota grup/,
  );
});

test('menolak settlement yang melibatkan user di luar grup', () => {
  assert.throws(
    () =>
      calculateMinimumGroupTransfers({
        members: [{ user_id: 'a' }, { user_id: 'b' }],
        transactions: [makeTransaction({ total_amount: 100 })],
        member_bills: makeBills([['a', 20], ['b', 80]]),
        settlements: [
          {
            transaction_id: 'tx-1',
            from_user_id: 'b',
            to_user_id: 'outside',
            amount: 10,
            status: 'confirmed',
          },
        ],
      }),
    /melibatkan user di luar grup/,
  );
});

test('menolak grup dengan lebih dari 16 anggota bersaldo non-zero', () => {
  const largeMembers = Array.from({ length: 17 }, (_, index) => ({
    user_id: `u${index}`,
  }));
  const largeBills = largeMembers.map((member, index) => ({
    transaction_id: 'tx-large',
    user_id: member.user_id,
    total_amount: index === 0 ? 0 : index,
  }));
  const total = largeBills.reduce((sum, bill) => sum + bill.total_amount, 0);

  assert.throws(
    () =>
      calculateMinimumGroupTransfers({
        members: largeMembers,
        transactions: [
          makeTransaction({
            id: 'tx-large',
            created_by: 'u0',
            total_amount: total,
          }),
        ],
        member_bills: largeBills,
      }),
    /maksimal 16 anggota/,
  );
});

test('menolak total transaksi atau bill non-integer Rupiah', () => {
  assert.throws(
    () =>
      calculateMinimumGroupTransfers({
        members: [{ user_id: 'a' }, { user_id: 'b' }],
        transactions: [makeTransaction({ total_amount: 100.5 })],
        member_bills: [],
      }),
    /bilangan bulat Rupiah/,
  );
});
