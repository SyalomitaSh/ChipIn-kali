import { authenticatedRequest } from './api';
import type { AuthUser } from './auth.service';

export type UserProfile = AuthUser & {
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
};

export type UserProfileResponse = {
  success: boolean;
  data: {
    user: UserProfile;
  };
};

export type AvatarFilePayload = {
  uri: string;
  name: string;
  type: string;
};

export type UpdateProfilePayload = {
  full_name?: string;
  avatar?: AvatarFilePayload;
};

// In-memory cache-bust map keyed by base avatar URL so RN <Image> immediately refreshes
// after upsert uploads to the same Supabase Storage path (USER_ID/avatar).
const avatarVersionMap = new Map<string, number>();

function stripQueryParams(url: string): string {
  const idx = url.indexOf('?');
  return idx >= 0 ? url.slice(0, idx) : url;
}

export function bumpAvatarCacheVersion(avatarUrl?: string | null): void {
  if (!avatarUrl?.trim()) return;
  avatarVersionMap.set(stripQueryParams(avatarUrl.trim()), Date.now());
}

export function resolveAvatarUrl(
  avatarUrl?: string | null,
  fallbackVersion?: string | number | null,
): string | null {
  if (!avatarUrl?.trim()) return null;

  const trimmed = avatarUrl.trim();
  const baseUrl = stripQueryParams(trimmed);
  const bumpedVersion = avatarVersionMap.get(baseUrl);
  const version = bumpedVersion ?? fallbackVersion;

  if (!version) return trimmed;

  const separator = trimmed.includes('?') ? '&' : '?';
  return `${trimmed}${separator}v=${encodeURIComponent(String(version))}`;
}

/**
 * BL-03: GET /api/users/me
 */
export async function getMyProfile(): Promise<UserProfileResponse> {
  return authenticatedRequest<UserProfileResponse>('/users/me', {
    method: 'GET',
  });
}

/**
 * BL-03: PATCH /api/users/me
 * - Uses application/json when updating only full_name.
 * - Uses multipart/form-data when uploading avatar (with optional full_name).
 */
export async function updateMyProfile(
  payload: UpdateProfilePayload,
): Promise<UserProfileResponse> {
  if (payload.avatar) {
    const formData = new FormData();

    formData.append('avatar', {
      uri: payload.avatar.uri,
      name: payload.avatar.name,
      type: payload.avatar.type,
    } as unknown as Blob);

    if (payload.full_name !== undefined) {
      formData.append('full_name', payload.full_name.trim());
    }

    const response = await authenticatedRequest<UserProfileResponse>(
      '/users/me',
      {
        method: 'PATCH',
        body: formData,
        timeoutMs: 25000,
      },
    );

    if (response.data?.user?.avatar_url) {
      bumpAvatarCacheVersion(response.data.user.avatar_url);
    }

    return response;
  }

  const body: Record<string, string> = {};
  if (payload.full_name !== undefined) {
    body.full_name = payload.full_name.trim();
  }

  return authenticatedRequest<UserProfileResponse>('/users/me', {
    method: 'PATCH',
    body,
  });
}
