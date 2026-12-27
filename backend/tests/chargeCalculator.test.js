import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTaxAndServiceCharge } from '../src/utils/chargeCalculator.js';

const members = [
  { user_id: 'user-a', item_subtotal: 60000 },
  { user_id: 'user-b', item_subtotal: 40000 },
  { user_id: 'user-c', item_subtotal: 17000 },
];

test('menghitung tax 10% dan service charge 5% sesuai Figma', () => {
  const result = calculateTaxAndServiceCharge({
    subtotal: 117000,
    taxes: [{ description: 'Tax', calculation_type: 'percentage', value: 10 }],
    service_charge: { calculation_type: 'percentage', value: 5 },
    members,
  });

  assert.equal(result.total_tax, 11700);
  assert.equal(result.total_service_charge, 5850);
  assert.equal(result.total_amount, 134550);
});

test('mendistribusikan tax dan service charge proporsional ke subtotal anggota', () => {
  const result = calculateTaxAndServiceCharge({
    subtotal: 117000,
    taxes: [{ calculation_type: 'percentage', value: 10 }],
    service_charge: { calculation_type: 'percentage', value: 5 },
    members,
  });

  assert.deepEqual(
    result.members.map(({ user_id, tax_amount, service_charge_amount, total_amount }) => ({
      user_id, tax_amount, service_charge_amount, total_amount,
    })),
    [
      { user_id: 'user-a', tax_amount: 6000, service_charge_amount: 3000, total_amount: 69000 },
      { user_id: 'user-b', tax_amount: 4000, service_charge_amount: 2000, total_amount: 46000 },
      { user_id: 'user-c', tax_amount: 1700, service_charge_amount: 850, total_amount: 19550 },
    ],
  );
});

test('mendukung beberapa tax dan membagi setiap tax proporsional', () => {
  const result = calculateTaxAndServiceCharge({
    subtotal: 100000,
    taxes: [
      { description: 'Tax A', calculation_type: 'percentage', value: 10 },
      { description: 'Tax B', calculation_type: 'percentage', value: 2 },
    ],
    service_charge: { calculation_type: 'flat', value: 5000 },
    members: [
      { user_id: 'user-a', item_subtotal: 60000 },
      { user_id: 'user-b', item_subtotal: 40000 },
    ],
  });

  assert.equal(result.total_tax, 12000);
  assert.deepEqual(result.members.map((member) => member.tax_amount), [7200, 4800]);
  assert.deepEqual(result.members.map((member) => member.service_charge_amount), [3000, 2000]);
  assert.equal(result.total_amount, 117000);
});

test('mendukung tax dan service charge nominal tetap', () => {
  const result = calculateTaxAndServiceCharge({
    subtotal: 100000,
    taxes: [{ calculation_type: 'flat', value: 3000 }],
    service_charge: { calculation_type: 'flat', value: 2000 },
    members: [
      { user_id: 'user-a', item_subtotal: 75000 },
      { user_id: 'user-b', item_subtotal: 25000 },
    ],
  });

  assert.equal(result.total_amount, 105000);
  assert.deepEqual(result.members.map((member) => member.tax_amount), [2250, 750]);
  assert.deepEqual(result.members.map((member) => member.service_charge_amount), [1500, 500]);
});

test('membagi sisa pembulatan dan menjaga jumlah alokasi sama dengan biaya', () => {
  const result = calculateTaxAndServiceCharge({
    subtotal: 3,
    taxes: [{ calculation_type: 'flat', value: 2 }],
    service_charge: { calculation_type: 'flat', value: 1 },
    members: [
      { user_id: 'user-a', item_subtotal: 1 },
      { user_id: 'user-b', item_subtotal: 1 },
      { user_id: 'user-c', item_subtotal: 1 },
    ],
  });

  assert.deepEqual(result.members.map((member) => member.tax_amount), [1, 1, 0]);
  assert.deepEqual(result.members.map((member) => member.service_charge_amount), [1, 0, 0]);
  assert.equal(result.members.reduce((sum, member) => sum + member.total_amount, 0), 6);
});

test('hasil kalkulasi berubah ketika subtotal/alokasi anggota berubah', () => {
  const initial = calculateTaxAndServiceCharge({
    subtotal: 100000,
    taxes: [{ calculation_type: 'percentage', value: 10 }],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [
      { user_id: 'user-a', item_subtotal: 60000 },
      { user_id: 'user-b', item_subtotal: 40000 },
    ],
  });

  const updated = calculateTaxAndServiceCharge({
    subtotal: 100000,
    taxes: [{ calculation_type: 'percentage', value: 10 }],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [
      { user_id: 'user-a', item_subtotal: 20000 },
      { user_id: 'user-b', item_subtotal: 80000 },
    ],
  });

  assert.deepEqual(initial.members.map((member) => member.tax_amount), [6000, 4000]);
  assert.deepEqual(updated.members.map((member) => member.tax_amount), [2000, 8000]);
});

test('menolak subtotal anggota yang tidak sama dengan subtotal transaksi', () => {
  assert.throws(() => calculateTaxAndServiceCharge({
    subtotal: 100000,
    taxes: [],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: 90000 }],
  }), /harus sama/);
});

test('menolak user duplikat', () => {
  assert.throws(() => calculateTaxAndServiceCharge({
    subtotal: 100,
    taxes: [],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [
      { user_id: 'user-a', item_subtotal: 50 },
      { user_id: 'user-a', item_subtotal: 50 },
    ],
  }), /duplikat/);
});

test('menolak subtotal negatif atau desimal', () => {
  assert.throws(() => calculateTaxAndServiceCharge({
    subtotal: -1,
    taxes: [],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: -1 }],
  }), /subtotal/);
});

test('menolak persentase di atas 100', () => {
  assert.throws(() => calculateTaxAndServiceCharge({
    subtotal: 10000,
    taxes: [{ calculation_type: 'percentage', value: 101 }],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: 10000 }],
  }), /0 dan 100/);
});

test('menolak pembagian biaya jika subtotal nol tetapi biaya flat positif', () => {
  assert.throws(() => calculateTaxAndServiceCharge({
    subtotal: 0,
    taxes: [{ calculation_type: 'flat', value: 1000 }],
    service_charge: { calculation_type: 'flat', value: 0 },
    members: [{ user_id: 'user-a', item_subtotal: 0 }],
  }), /subtotal transaksi 0/);
});
