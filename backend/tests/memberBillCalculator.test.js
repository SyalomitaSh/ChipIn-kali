import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGroupMemberTotals } from '../src/utils/memberBillCalculator.js';

const members = [
  { user_id: 'user-a' },
  { user_id: 'user-b' },
  { user_id: 'user-c' },
];

test('menjumlahkan seluruh tagihan per anggota dalam satu grup', () => {
  const result = calculateGroupMemberTotals({
    members,
    member_bills: [
      { user_id: 'user-a', total_amount: 50000 },
      { user_id: 'user-a', total_amount: 25000 },
      { user_id: 'user-b', total_amount: 40000 },
      { user_id: 'user-c', total_amount: 15000 },
    ],
  });

  assert.deepEqual(result, {
    members: [
      { user_id: 'user-a', total_amount: 75000, transaction_count: 2 },
      { user_id: 'user-b', total_amount: 40000, transaction_count: 1 },
      { user_id: 'user-c', total_amount: 15000, transaction_count: 1 },
    ],
    total_amount: 130000,
  });
});

test('anggota tanpa transaksi tetap ditampilkan dengan total nol', () => {
  const result = calculateGroupMemberTotals({
    members,
    member_bills: [{ user_id: 'user-a', total_amount: 10000 }],
  });

  assert.deepEqual(result.members[1], {
    user_id: 'user-b',
    total_amount: 0,
    transaction_count: 0,
  });
  assert.deepEqual(result.members[2], {
    user_id: 'user-c',
    total_amount: 0,
    transaction_count: 0,
  });
});

test('total berubah ketika ada member bill dari transaksi baru', () => {
  const before = calculateGroupMemberTotals({
    members,
    member_bills: [{ user_id: 'user-a', total_amount: 20000 }],
  });
  const after = calculateGroupMemberTotals({
    members,
    member_bills: [
      { user_id: 'user-a', total_amount: 20000 },
      { user_id: 'user-a', total_amount: 30000 },
    ],
  });

  assert.equal(before.members[0].total_amount, 20000);
  assert.equal(after.members[0].total_amount, 50000);
  assert.equal(after.members[0].transaction_count, 2);
});

test('total dihitung ulang saat nilai member bill berubah', () => {
  const result = calculateGroupMemberTotals({
    members,
    member_bills: [
      { user_id: 'user-a', total_amount: 35000 },
      { user_id: 'user-b', total_amount: 10000 },
    ],
  });

  assert.equal(result.members[0].total_amount, 35000);
  assert.equal(result.total_amount, 45000);
});

test('mengembalikan nol jika semua anggota belum memiliki tagihan', () => {
  const result = calculateGroupMemberTotals({ members, member_bills: [] });

  assert.equal(result.total_amount, 0);
  assert.ok(result.members.every((member) => member.total_amount === 0));
});

test('menolak members kosong', () => {
  assert.throws(
    () => calculateGroupMemberTotals({ members: [], member_bills: [] }),
    /members harus berupa array yang tidak kosong/,
  );
});

test('menolak member_bills yang bukan array', () => {
  assert.throws(
    () => calculateGroupMemberTotals({ members, member_bills: null }),
    /member_bills harus berupa array/,
  );
});

test('menolak user_id anggota duplikat', () => {
  assert.throws(
    () =>
      calculateGroupMemberTotals({
        members: [{ user_id: 'user-a' }, { user_id: 'user-a' }],
        member_bills: [],
      }),
    /user_id anggota duplikat/,
  );
});

test('menolak tagihan milik user yang bukan anggota grup', () => {
  assert.throws(
    () =>
      calculateGroupMemberTotals({
        members,
        member_bills: [{ user_id: 'user-x', total_amount: 1000 }],
      }),
    /bukan anggota grup/,
  );
});

test('menolak nominal negatif, desimal, atau bukan angka aman', () => {
  for (const total_amount of [-1, 10.5, Number.MAX_SAFE_INTEGER + 1, '1000']) {
    assert.throws(
      () =>
        calculateGroupMemberTotals({
          members,
          member_bills: [{ user_id: 'user-a', total_amount }],
        }),
      /bilangan bulat Rupiah/,
    );
  }
});

test('menolak akumulasi total yang melebihi batas angka aman', () => {
  assert.throws(
    () =>
      calculateGroupMemberTotals({
        members,
        member_bills: [
          { user_id: 'user-a', total_amount: Number.MAX_SAFE_INTEGER },
          { user_id: 'user-a', total_amount: 1 },
        ],
      }),
    /melebihi batas angka aman/,
  );
});

test('menolak akumulasi total grup yang melebihi batas angka aman', () => {
  assert.throws(
    () =>
      calculateGroupMemberTotals({
        members,
        member_bills: [
          { user_id: 'user-a', total_amount: Number.MAX_SAFE_INTEGER - 1 },
          { user_id: 'user-b', total_amount: 2 },
        ],
      }),
    /Total tagihan grup melebihi batas angka aman/,
  );
});
