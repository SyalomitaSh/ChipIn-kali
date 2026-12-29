import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';

// POST /api/groups/:groupId/transactions
export const createGroupTransaction = async (req, res) => {
  const { groupId } = req.validated.params;
  const { title, transaction_date: transactionDate, payer_id: payerId } = req.body;
  const userId = req.user.id;

  // The payer must be an active member of the same group.
  const { data: payerMembership, error: payerError } = await supabaseAdmin
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId)
    .eq('user_id', payerId)
    .eq('status', 'active')
    .maybeSingle();

  if (payerError) {
    console.error('Check transaction payer membership error:', payerError);
    throw new AppError(
      500,
      'PAYER_VALIDATION_FAILED',
      'Gagal memeriksa keanggotaan pembayar'
    );
  }

  if (!payerMembership) {
    throw new AppError(
      400,
      'INVALID_PAYER',
      'Pembayar harus merupakan anggota aktif dari grup ini'
    );
  }

  const transactionPayload = {
    group_id: groupId,
    created_by: userId,
    payer_id: payerId,
    title,
    status: 'draft',
  };

  // Let PostgreSQL apply CURRENT_DATE when transaction_date is omitted.
  if (transactionDate) {
    transactionPayload.transaction_date = transactionDate;
  }

  const { data: transaction, error } = await supabaseAdmin
    .from('transactions')
    .insert(transactionPayload)
    .select('id, group_id, created_by, payer_id, title, description, transaction_date, subtotal, total_amount, status, created_at, updated_at')
    .single();

  if (error) {
    console.error('Create transaction error:', error);
    throw new AppError(
      500,
      'TRANSACTION_CREATE_FAILED',
      'Gagal membuat transaksi'
    );
  }

  return res.status(201).json({
    success: true,
    data: {
      transaction,
    },
  });
};
