import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTransactionSchema,
  groupIdParamsSchema,
} from '../src/validators/transaction.validator.js';

const validPayload = {
  title: 'Makan bersama',
  payer_id: '11111111-1111-4111-8111-111111111111',
};

test('menerima payload transaksi dengan tanggal opsional', () => {
  const result = createTransactionSchema.safeParse(validPayload);
  assert.equal(result.success, true);
  assert.equal(result.data.title, 'Makan bersama');
});

test('menerima tanggal transaksi valid', () => {
  const result = createTransactionSchema.safeParse({
    ...validPayload,
    transaction_date: '2026-12-29',
  });
  assert.equal(result.success, true);
});

test('menolak judul kosong', () => {
  const result = createTransactionSchema.safeParse({
    ...validPayload,
    title: '   ',
  });
  assert.equal(result.success, false);
});

test('menolak payer_id yang tidak valid', () => {
  const result = createTransactionSchema.safeParse({
    ...validPayload,
    payer_id: 'not-a-uuid',
  });
  assert.equal(result.success, false);
});

test('menolak tanggal yang tidak valid', () => {
  const result = createTransactionSchema.safeParse({
    ...validPayload,
    transaction_date: '2026-02-30',
  });
  assert.equal(result.success, false);
});

test('menolak field yang tidak dikenal', () => {
  const result = createTransactionSchema.safeParse({
    ...validPayload,
    group_id: '11111111-1111-4111-8111-111111111111',
  });
  assert.equal(result.success, false);
});

test('menolak groupId yang bukan UUID', () => {
  const result = groupIdParamsSchema.safeParse({ groupId: 'invalid' });
  assert.equal(result.success, false);
});
