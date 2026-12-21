import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';

const RECEIPT_BUCKET = 'receipts';
const SIGNED_URL_TTL_SECONDS = 60 * 60;

const fileExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

// POST /api/groups/:groupId/receipts
// Upload receipt before a transaction exists. OCR/transaction creation are separate flows.
export const uploadGroupReceipt = async (req, res) => {
  const { groupId } = req.validated.params;
  const userId = req.user.id;
  const file = req.file;

  if (!file) {
    throw new AppError(400, 'RECEIPT_REQUIRED', 'Foto struk wajib diunggah');
  }

  const { data: membership, error: membershipError } = await supabaseAdmin
    .from('group_members')
    .select('id')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle();

  if (membershipError) {
    console.error('Check receipt uploader membership error:', membershipError);
    throw new AppError(500, 'GROUP_ACCESS_CHECK_FAILED', 'Gagal memeriksa akses grup');
  }

  if (!membership) {
    throw new AppError(403, 'GROUP_ACCESS_FORBIDDEN', 'Kamu bukan anggota aktif grup ini');
  }

  const extension = fileExtensions[file.mimetype];
  const storagePath = `${groupId}/${userId}/${randomUUID()}.${extension}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(RECEIPT_BUCKET)
    .upload(storagePath, file.buffer, {
      contentType: file.mimetype,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    console.error('Upload receipt storage error:', uploadError);
    throw new AppError(500, 'RECEIPT_UPLOAD_FAILED', 'Gagal mengunggah foto struk');
  }

  const { data: receiptScan, error: insertError } = await supabaseAdmin
    .from('receipt_scans')
    .insert({
      group_id: groupId,
      transaction_id: null,
      uploaded_by: userId,
      // Bucket is private; database stores the object path, not a public URL.
      image_url: storagePath,
      status: 'pending',
    })
    .select('id, group_id, transaction_id, uploaded_by, image_url, status, scanned_at')
    .single();

  if (insertError) {
    console.error('Create receipt scan record error:', insertError);
    const { error: cleanupError } = await supabaseAdmin.storage
      .from(RECEIPT_BUCKET)
      .remove([storagePath]);

    if (cleanupError) console.error('Receipt storage cleanup error:', cleanupError);
    throw new AppError(500, 'RECEIPT_RECORD_CREATE_FAILED', 'Foto terunggah tetapi gagal menyimpan data struk');
  }

  const { data: signedUrlData, error: signedUrlError } = await supabaseAdmin.storage
    .from(RECEIPT_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

  if (signedUrlError) {
    console.error('Create receipt signed URL error:', signedUrlError);
  }

  return res.status(201).json({
    success: true,
    data: {
      receipt_scan: {
        ...receiptScan,
        image_url: signedUrlData?.signedUrl ?? null,
        url_expires_in: signedUrlData?.signedUrl ? SIGNED_URL_TTL_SECONDS : null,
      },
    },
  });
};
