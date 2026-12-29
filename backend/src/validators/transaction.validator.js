import { z } from 'zod';

export const groupIdParamsSchema = z.object({
  groupId: z.string().uuid('ID grup tidak valid'),
}).strict();

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  }, 'Tanggal tidak valid');

export const createTransactionSchema = z.object({
  title: z.string().trim().min(1, 'Judul transaksi wajib diisi').max(150),
  transaction_date: dateSchema.optional(),
  payer_id: z.string().uuid('ID pembayar tidak valid'),
}).strict();
