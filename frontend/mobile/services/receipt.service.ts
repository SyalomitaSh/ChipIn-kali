import { authenticatedRequest } from './api';

export const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (BL-20 BE contract)
export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedReceiptMimeType = (typeof ALLOWED_RECEIPT_MIME_TYPES)[number];

export type ReceiptImageFile = {
  uri: string;
  name: string;
  type: AllowedReceiptMimeType;
  sizeBytes?: number;
  width?: number;
  height?: number;
  source: 'camera' | 'gallery';
};

export type ReceiptScanStatus =
  | 'pending'
  | 'processing'
  | 'review'
  | 'approved'
  | 'rejected'
  | 'failed';

export type ReceiptScanRecord = {
  id: string;
  group_id: string;
  transaction_id: string | null;
  uploaded_by: string;
  status: ReceiptScanStatus;
  scanned_at: string;
};

export type UploadReceiptResponse = {
  success: boolean;
  data: {
    receipt_scan: ReceiptScanRecord;
  };
};

type RawImageInput = {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number;
  width?: number;
  height?: number;
  format?: 'jpg' | 'png';
  source: 'camera' | 'gallery';
};

export function validateReceiptImage(
  input: RawImageInput,
): { file: ReceiptImageFile } | { error: string } {
  if (!input.uri?.trim()) {
    return { error: 'Receipt image is required.' };
  }

  let resolvedMime: AllowedReceiptMimeType | null = null;
  const rawMime = input.mimeType?.toLowerCase();

  if (rawMime === 'image/jpeg' || rawMime === 'image/jpg') {
    resolvedMime = 'image/jpeg';
  } else if (rawMime === 'image/png') {
    resolvedMime = 'image/png';
  } else if (rawMime === 'image/webp') {
    resolvedMime = 'image/webp';
  } else if (rawMime) {
    return { error: 'Receipt image format must be JPG, PNG, or WebP.' };
  } else if (input.format === 'png') {
    resolvedMime = 'image/png';
  } else if (input.format === 'jpg') {
    resolvedMime = 'image/jpeg';
  } else {
    const checkName = (input.fileName ?? input.uri).toLowerCase();
    if (checkName.endsWith('.png')) {
      resolvedMime = 'image/png';
    } else if (checkName.endsWith('.webp')) {
      resolvedMime = 'image/webp';
    } else if (checkName.endsWith('.jpg') || checkName.endsWith('.jpeg')) {
      resolvedMime = 'image/jpeg';
    }
  }

  if (!resolvedMime) {
    return { error: 'Receipt image format must be JPG, PNG, or WebP.' };
  }

  if (
    input.fileSize !== undefined &&
    input.fileSize > MAX_RECEIPT_SIZE_BYTES
  ) {
    return { error: 'Receipt image size must be 5 MB or smaller.' };
  }

  const ext =
    resolvedMime === 'image/png'
      ? 'png'
      : resolvedMime === 'image/webp'
        ? 'webp'
        : 'jpg';

  return {
    file: {
      uri: input.uri,
      name: `receipt.${ext}`,
      type: resolvedMime,
      sizeBytes: input.fileSize,
      width: input.width,
      height: input.height,
      source: input.source,
    },
  };
}

export function formatFileSize(bytes?: number): string | null {
  if (bytes === undefined || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * BL-20: POST /api/groups/:groupId/receipts
 * Sends multipart/form-data with field `receipt` (JPG/JPEG, PNG, or WebP, max 5 MB).
 * Uses XMLHttpRequest transport inside api.ts for Android reliability.
 */
export async function uploadGroupReceipt(
  groupId: string,
  image: ReceiptImageFile,
): Promise<UploadReceiptResponse> {
  const formData = new FormData();

  formData.append('receipt', {
    uri: image.uri,
    name: image.name,
    type: image.type,
  } as unknown as Blob);

  return authenticatedRequest<UploadReceiptResponse>(
    `/groups/${encodeURIComponent(groupId)}/receipts`,
    {
      method: 'POST',
      body: formData,
      timeoutMs: 30000,
    },
  );
}
