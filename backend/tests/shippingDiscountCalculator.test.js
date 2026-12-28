import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateShippingAndDiscount } from '../src/utils/shippingDiscountCalculator.js';

const members = [
  { user_id: 'user-a', item_subtotal: 50000 },
  { user_id: 'user-b', item_subtotal: 30000 },
  { user_id: 'user-c', item_subtotal: 20000 },
];

test('membagi ongkir secara rata', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 100000,
    shipping: { amount: 30000, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 0 },
    members,
  });

  assert.deepEqual(result.shipping.allocations, [
    { user_id: 'user-a', amount: 10000 },
    { user_id: 'user-b', amount: 10000 },
    { user_id: 'user-c', amount: 10000 },
  ]);
  assert.equal(result.total_amount, 130000);
});

test('membagi ongkir secara proporsional berdasarkan subtotal item anggota', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 100000,
    shipping: { amount: 30000, distribution_type: 'proportional' },
    discount: { calculation_type: 'flat', value: 0 },
    members,
  });

  assert.deepEqual(result.shipping.allocations, [
    { user_id: 'user-a', amount: 15000 },
    { user_id: 'user-b', amount: 9000 },
    { user_id: 'user-c', amount: 6000 },
  ]);
});

test('menghitung diskon persentase dari total sebelum diskon', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 100000,
    shipping: { amount: 20000, distribution_type: 'equal' },
    discount: { calculation_type: 'percentage', value: 10 },
    members,
  });

  assert.equal(result.total_before_discount, 120000);
  assert.equal(result.total_discount, 12000);
  assert.equal(result.total_amount, 108000);
  assert.deepEqual(result.members.map((member) => member.discount_amount), [
    5667, 3667, 2666,
  ]);
  assert.deepEqual(result.members.map((member) => member.total_amount), [
    51000, 33000, 24000,
  ]);
});

test('mendistribusikan diskon nominal secara proporsional terhadap tagihan sebelum diskon', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 100000,
    shipping: { amount: 0, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 15000 },
    members,
  });

  assert.deepEqual(result.members.map((member) => member.discount_amount), [
    7500, 4500, 3000,
  ]);
  assert.equal(result.total_amount, 85000);
});

test('menjaga total alokasi sama dengan total akhir pada pembulatan Rupiah', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 3,
    shipping: { amount: 2, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 2 },
    members: [
      { user_id: 'user-a', item_subtotal: 1 },
      { user_id: 'user-b', item_subtotal: 1 },
      { user_id: 'user-c', item_subtotal: 1 },
    ],
  });

  assert.equal(result.members.reduce((sum, member) => sum + member.total_amount, 0), 3);
  assert.equal(result.total_amount, 3);
});

test('menolak diskon nominal yang melebihi total sebelum diskon', () => {
  assert.throws(() => calculateShippingAndDiscount({
    subtotal: 10000,
    shipping: { amount: 1000, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 11001 },
    members: [{ user_id: 'user-a', item_subtotal: 10000 }],
  }), /tidak boleh melebihi total tagihan/);
});

test('diskon 100 persen menghasilkan total nol, bukan negatif', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 10000,
    shipping: { amount: 1000, distribution_type: 'equal' },
    discount: { calculation_type: 'percentage', value: 100 },
    members: [{ user_id: 'user-a', item_subtotal: 10000 }],
  });

  assert.equal(result.total_amount, 0);
  assert.equal(result.members[0].total_amount, 0);
});

test('menolak persentase diskon di atas 100', () => {
  assert.throws(() => calculateShippingAndDiscount({
    subtotal: 10000,
    shipping: { amount: 0, distribution_type: 'equal' },
    discount: { calculation_type: 'percentage', value: 100.01 },
    members: [{ user_id: 'user-a', item_subtotal: 10000 }],
  }), /0 dan 100/);
});

test('menolak metode pembagian ongkir yang tidak dikenal', () => {
  assert.throws(() => calculateShippingAndDiscount({
    subtotal: 10000,
    shipping: { amount: 1000, distribution_type: 'random' },
    discount: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: 10000 }],
  }), /equal atau proportional/);
});

test('menolak subtotal anggota yang tidak sama dengan subtotal transaksi', () => {
  assert.throws(() => calculateShippingAndDiscount({
    subtotal: 10000,
    shipping: { amount: 1000, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: 9000 }],
  }), /harus sama/);
});

test('menolak nominal ongkir negatif atau desimal', () => {
  assert.throws(() => calculateShippingAndDiscount({
    subtotal: 10000,
    shipping: { amount: -1, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: 10000 }],
  }), /shipping.amount/);
});

test('mengalokasikan diskon secara deterministik ketika ada sisa pembulatan', () => {
  const result = calculateShippingAndDiscount({
    subtotal: 3,
    shipping: { amount: 0, distribution_type: 'equal' },
    discount: { calculation_type: 'flat', value: 2 },
    members: [
      { user_id: 'user-a', item_subtotal: 1 },
      { user_id: 'user-b', item_subtotal: 1 },
      { user_id: 'user-c', item_subtotal: 1 },
    ],
  });

  assert.deepEqual(result.members.map((member) => member.discount_amount), [1, 1, 0]);
});
