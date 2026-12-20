import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';

const JOIN_CODES_STORAGE_KEY = 'chipin_group_join_codes';
const PENDING_JOIN_CODE_KEY = 'chipin_pending_join_code';

const INVITE_WEB_BASE_URL = process.env.EXPO_PUBLIC_INVITE_BASE_URL?.replace(
  /\/+$/,
  '',
);

let memoryJoinCodeCache: Record<string, string> | null = null;

export function normalizeJoinCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Extracts a join code from either a raw code ("A1B2C3D4E5")
 * or a full invite link ("https://chipin.app/join/A1B2C3D4E5", "mobile://join/A1B2C3D4E5", etc.).
 */
export function extractJoinCode(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const joinPathMatch = /\/join\/([A-Za-z0-9-]{6,30})(?:[/?#]|$)/i.exec(
    trimmed,
  );
  if (joinPathMatch?.[1]) {
    return joinPathMatch[1].toUpperCase();
  }

  if (/^[A-Za-z0-9-]{6,30}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return null;
}

/**
 * Builds the human-readable invite link displayed in the Invite modal (matching Figma).
 * Uses EXPO_PUBLIC_INVITE_BASE_URL if configured; otherwise falls back to the placeholder domain display.
 */
export function buildDisplayInviteLink(joinCode: string): string {
  const code = normalizeJoinCode(joinCode);
  if (INVITE_WEB_BASE_URL) {
    return `${INVITE_WEB_BASE_URL}/join/${code}`;
  }
  return `chipin.app/join/${code}`;
}

/**
 * Builds the scannable deep link encoded in the QR code so opening it on-device
 * resolves directly to the app's /join/:joinCode route even before a custom web domain exists.
 */
export function buildQrInviteValue(joinCode: string): string {
  const code = normalizeJoinCode(joinCode);
  if (INVITE_WEB_BASE_URL) {
    return `${INVITE_WEB_BASE_URL}/join/${code}`;
  }
  return Linking.createURL(`join/${code}`);
}

async function readJoinCodeMap(): Promise<Record<string, string>> {
  if (memoryJoinCodeCache) {
    return memoryJoinCodeCache;
  }

  try {
    const raw = await SecureStore.getItemAsync(JOIN_CODES_STORAGE_KEY);
    if (!raw) {
      memoryJoinCodeCache = {};
      return memoryJoinCodeCache;
    }

    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      memoryJoinCodeCache = parsed as Record<string, string>;
      return memoryJoinCodeCache;
    }
  } catch {
    // Ignore corrupted cache and reset safely
  }

  memoryJoinCodeCache = {};
  return memoryJoinCodeCache;
}

export async function saveGroupJoinCode(
  groupId: string,
  joinCode?: string | null,
): Promise<void> {
  if (!groupId || !joinCode?.trim()) return;

  const map = await readJoinCodeMap();
  const normalized = normalizeJoinCode(joinCode);

  if (map[groupId] === normalized) return;

  const nextMap = { ...map, [groupId]: normalized };
  memoryJoinCodeCache = nextMap;

  try {
    await SecureStore.setItemAsync(
      JOIN_CODES_STORAGE_KEY,
      JSON.stringify(nextMap),
    );
  } catch {
    // Non-fatal: in-memory cache still preserves the code for current session
  }
}

export async function saveGroupJoinCodesFromList(
  groups: Array<{ id: string; join_code?: string | null }>,
): Promise<void> {
  const updates = groups.filter((g) => Boolean(g.id && g.join_code?.trim()));
  if (updates.length === 0) return;

  const map = await readJoinCodeMap();
  let changed = false;
  const nextMap = { ...map };

  for (const item of updates) {
    const normalized = normalizeJoinCode(item.join_code!);
    if (nextMap[item.id] !== normalized) {
      nextMap[item.id] = normalized;
      changed = true;
    }
  }

  if (!changed) return;
  memoryJoinCodeCache = nextMap;

  try {
    await SecureStore.setItemAsync(
      JOIN_CODES_STORAGE_KEY,
      JSON.stringify(nextMap),
    );
  } catch {
    // Non-fatal
  }
}

export async function getCachedGroupJoinCode(
  groupId: string,
): Promise<string | null> {
  if (!groupId) return null;
  const map = await readJoinCodeMap();
  return map[groupId] ?? null;
}

export async function savePendingJoinCode(joinCode: string): Promise<void> {
  const normalized = normalizeJoinCode(joinCode);
  if (!normalized) return;
  await SecureStore.setItemAsync(PENDING_JOIN_CODE_KEY, normalized);
}

export async function getPendingJoinCode(): Promise<string | null> {
  return SecureStore.getItemAsync(PENDING_JOIN_CODE_KEY);
}

export async function clearPendingJoinCode(): Promise<void> {
  await SecureStore.deleteItemAsync(PENDING_JOIN_CODE_KEY);
}
