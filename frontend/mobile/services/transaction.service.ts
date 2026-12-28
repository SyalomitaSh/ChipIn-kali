import { getTodayIsoDate } from '@/components/ui/DatePickerModal';

import { ApiError, authenticatedRequest } from './api';

export type CostSplitMethod = 'proportional' | 'equal';
export type TransactionInputMethod = 'manual' | 'ocr';

export type CreateTransactionPayload = {
  title: string;
  date?: string | null;
  paid_by: string;
  tax?: number;
  service_charge?: number;
  shipping?: number;
  discount?: number;
  cost_split_method?: CostSplitMethod;
};

export type TransactionRecord = {
  id: string;
  group_id: string | null;
  group_name?: string | null;
  title: string;
  date: string;
  paid_by: string;
  paid_by_name?: string | null;
  input_method?: TransactionInputMethod;
  tax: number;
  service_charge: number;
  shipping: number;
  discount: number;
  cost_split_method: CostSplitMethod;
  is_local_draft?: boolean;
};

export type GroupTransactionSummary = {
  id: string;
  title: string;
  date: string;
  total: number;
};

type CreateTransactionApiResponse = {
  success?: boolean;
  data: {
    id: string | number;
    group_id: string | number | null;
    title: string;
    date: string;
    paid_by: string | number;
    tax?: number;
    service_charge?: number;
    shipping?: number;
    discount?: number;
    cost_split_method?: CostSplitMethod;
  };
};

type GroupTransactionsApiResponse = {
  success?: boolean;
  data: Array<{
    id: string | number;
    title: string;
    date: string;
    total: number;
  }>;
};

// In-memory local draft store used when backend transaction endpoints are still in Draft/not deployed,
// or for personal transactions (group_id === null) before a standalone endpoint is finalized.
const localDraftTransactions = new Map<string, TransactionRecord>();

export function resolveTransactionDate(date?: string | null): string {
  const trimmed = date?.trim();
  return trimmed && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? trimmed
    : getTodayIsoDate();
}

export function saveLocalTransactionDraft(
  draft: TransactionRecord,
): TransactionRecord {
  localDraftTransactions.set(draft.id, draft);
  return draft;
}

export function getLocalTransactionDraft(
  transactionId: string,
): TransactionRecord | null {
  return localDraftTransactions.get(transactionId) ?? null;
}

export function getLocalGroupTransactionDrafts(
  groupId: string,
): TransactionRecord[] {
  return Array.from(localDraftTransactions.values()).filter(
    (item) => item.group_id === groupId,
  );
}

function buildLocalDraft(params: {
  groupId: string | null;
  groupName?: string | null;
  payload: CreateTransactionPayload;
  paidByName?: string | null;
  inputMethod: TransactionInputMethod;
}): TransactionRecord {
  const draft: TransactionRecord = {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    group_id: params.groupId,
    group_name: params.groupName ?? null,
    title: params.payload.title.trim(),
    date: resolveTransactionDate(params.payload.date),
    paid_by: params.payload.paid_by,
    paid_by_name: params.paidByName ?? null,
    input_method: params.inputMethod,
    tax: params.payload.tax ?? 0,
    service_charge: params.payload.service_charge ?? 0,
    shipping: params.payload.shipping ?? 0,
    discount: params.payload.discount ?? 0,
    cost_split_method: params.payload.cost_split_method ?? 'proportional',
    is_local_draft: true,
  };

  return saveLocalTransactionDraft(draft);
}

/**
 * BL-10 (Draft Contract): POST /api/groups/:group_id/transactions
 * Creates a new transaction inside a group.
 * - Defaults `date` to today (YYYY-MM-DD) when omitted/blank (BL-10 AC #3).
 * - When `groupId` is null (optional personal transaction per BL-10 AC #1) or if backend
 *   has not deployed the Draft transactions route yet (404 NOT_FOUND), stores a local
 *   draft record cleanly so the UI flow continues seamlessly into OCR/manual item entry.
 */
export async function createTransaction(params: {
  groupId: string | null;
  groupName?: string | null;
  payload: CreateTransactionPayload;
  paidByName?: string | null;
  inputMethod: TransactionInputMethod;
}): Promise<{ transaction: TransactionRecord; syncedWithBackend: boolean }> {
  const resolvedDate = resolveTransactionDate(params.payload.date);
  const trimmedTitle = params.payload.title.trim();

  // AC #1: Personal transaction (group_id === null).
  // Draft API contract currently only defines /api/groups/:group_id/transactions,
  // so avoid guessing an unconfirmed endpoint and persist locally until BE confirms.
  if (!params.groupId) {
    return {
      transaction: buildLocalDraft({
        ...params,
        payload: { ...params.payload, title: trimmedTitle, date: resolvedDate },
      }),
      syncedWithBackend: false,
    };
  }

  const body: Record<string, unknown> = {
    title: trimmedTitle,
    date: resolvedDate,
    paid_by: params.payload.paid_by,
    tax: params.payload.tax ?? 0,
    service_charge: params.payload.service_charge ?? 0,
    shipping: params.payload.shipping ?? 0,
    discount: params.payload.discount ?? 0,
    cost_split_method: params.payload.cost_split_method ?? 'proportional',
  };

  try {
    const response = await authenticatedRequest<CreateTransactionApiResponse>(
      `/groups/${encodeURIComponent(params.groupId)}/transactions`,
      {
        method: 'POST',
        body,
      },
    );

    const created = response.data;
    const record: TransactionRecord = {
      id: String(created.id),
      group_id:
        created.group_id !== null && created.group_id !== undefined
          ? String(created.group_id)
          : params.groupId,
      group_name: params.groupName ?? null,
      title: created.title || trimmedTitle,
      date: created.date || resolvedDate,
      paid_by: String(created.paid_by ?? params.payload.paid_by),
      paid_by_name: params.paidByName ?? null,
      input_method: params.inputMethod,
      tax: created.tax ?? 0,
      service_charge: created.service_charge ?? 0,
      shipping: created.shipping ?? 0,
      discount: created.discount ?? 0,
      cost_split_method: created.cost_split_method ?? 'proportional',
      is_local_draft: false,
    };

    saveLocalTransactionDraft(record);
    return { transaction: record, syncedWithBackend: true };
  } catch (error) {
    // Graceful fallback while backend transaction endpoints are still in Draft (not yet deployed)
    if (error instanceof ApiError && error.status === 404 && error.code === 'NOT_FOUND') {
      return {
        transaction: buildLocalDraft({
          ...params,
          payload: { ...params.payload, title: trimmedTitle, date: resolvedDate },
        }),
        syncedWithBackend: false,
      };
    }

    throw error;
  }
}

/**
 * BL-10 (Draft Contract): GET /api/groups/:group_id/transactions
 */
export async function getGroupTransactions(
  groupId: string,
): Promise<GroupTransactionSummary[]> {
  const response = await authenticatedRequest<GroupTransactionsApiResponse>(
    `/groups/${encodeURIComponent(groupId)}/transactions`,
    { method: 'GET' },
  );

  return (response.data ?? []).map((item) => ({
    id: String(item.id),
    title: item.title,
    date: item.date,
    total: item.total,
  }));
}
