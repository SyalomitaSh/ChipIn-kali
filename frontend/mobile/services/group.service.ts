import { apiRequest, authenticatedRequest } from './api';

export type GroupBackground = {
  id: string;
  key: string;
  name: string;
  image_url: string;
};

export type GroupBackgroundsResponse = {
  success: boolean;
  data: {
    backgrounds: GroupBackground[];
  };
};

export type CreateGroupPayload = {
  name: string;
  description?: string | null;
  start_date?: string;
  end_date?: string | null;
  background_id?: string | null;
  member_ids?: string[];
};

export type CreatedGroup = {
  id: string;
  name: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  background_id: string | null;
  join_code?: string;
  created_by: string;
  created_at?: string;
  updated_at?: string;
};

export type GroupRole = 'owner' | 'admin' | 'member';
export type MembershipStatus = 'active' | 'pending' | 'left' | 'removed';

export type GroupMembership = {
  id?: string;
  group_id: string;
  user_id: string;
  role: GroupRole;
  status: MembershipStatus;
  joined_at?: string;
};

export type GroupInvitation = {
  id: string;
  group_id: string;
  invited_user_id: string | null;
  invite_code: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  expires_at: string | null;
  created_at: string;
};

export type CreateGroupResponse = {
  success: boolean;
  data: {
    group: CreatedGroup;
    membership: GroupMembership;
    invitations: GroupInvitation[];
  };
};

export type GroupSettlementStatus = 'unsettled' | 'settled' | 'no_bills';
export type GroupStatusFilter = 'all' | 'unsettled' | 'settled';

export type MyGroupSummary = {
  id: string;
  name: string;
  description: string | null;
  background_id: string | null;
  join_code?: string | null;
  created_by: string;
  created_at: string;
  total_members: number;
  total_bills: number;
  settlement_status: GroupSettlementStatus;
};

export type MyGroupsResponse = {
  success: boolean;
  data: {
    total: number;
    groups: MyGroupSummary[];
  };
};

export type GetMyGroupsParams = {
  search?: string;
  status?: GroupStatusFilter;
};

export type GroupMemberItem = {
  id: string;
  user_id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: GroupRole;
  is_admin: boolean;
  status: MembershipStatus;
  joined_at: string | null;
};

export type GroupMembersResponse = {
  success: boolean;
  data: {
    total_members: number;
    members: GroupMemberItem[];
  };
};

export type JoinGroupPreviewResponse = {
  success: boolean;
  data: {
    invitation: {
      join_code: string;
      expires_at: string | null;
    };
    group: {
      id: string;
      name: string;
      description: string | null;
      created_by: string;
      created_at: string;
    };
  };
};

export type JoinGroupResponse = {
  success: boolean;
  data: {
    group: {
      id: string;
      name: string;
    };
    membership: GroupMembership;
    already_member: boolean;
    message: string;
  };
};

/**
 * BL-05: GET /api/groups/join/:joinCode (Public)
 * Validates a join code and returns group preview info without requiring login.
 */
export async function getJoinGroupPreview(
  joinCode: string,
): Promise<JoinGroupPreviewResponse> {
  const normalized = joinCode.trim().toUpperCase();
  return apiRequest<JoinGroupPreviewResponse>(
    `/groups/join/${encodeURIComponent(normalized)}`,
    { method: 'GET' },
  );
}

/**
 * BL-05: POST /api/groups/join/:joinCode (Private)
 * Joins the authenticated user to the group using a valid join code.
 */
export async function joinGroupByCode(
  joinCode: string,
): Promise<JoinGroupResponse> {
  const normalized = joinCode.trim().toUpperCase();
  return authenticatedRequest<JoinGroupResponse>(
    `/groups/join/${encodeURIComponent(normalized)}`,
    { method: 'POST' },
  );
}

/**
 * BL-07: GET /api/groups/:groupId/members
 * Fetches active members of a group (requires active membership via BL-04).
 */
export async function getGroupMembers(
  groupId: string,
): Promise<GroupMembersResponse> {
  return authenticatedRequest<GroupMembersResponse>(
    `/groups/${encodeURIComponent(groupId)}/members`,
    { method: 'GET' },
  );
}

/**
 * BL-08: GET /api/groups
 * Fetches groups where the current user has an active membership (newest first).
 */
export async function getMyGroups(
  params: GetMyGroupsParams = {},
): Promise<MyGroupsResponse> {
  const queryParts: string[] = [];

  if (params.search !== undefined) {
    const trimmedSearch = params.search.trim();
    if (trimmedSearch.length > 0) {
      queryParts.push(`search=${encodeURIComponent(trimmedSearch)}`);
    }
  }

  if (params.status) {
    queryParts.push(`status=${encodeURIComponent(params.status)}`);
  }

  const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

  return authenticatedRequest<MyGroupsResponse>(`/groups${queryString}`, {
    method: 'GET',
  });
}

/**
 * BL-06: GET /api/groups/backgrounds
 */
export async function getGroupBackgrounds(): Promise<GroupBackgroundsResponse> {
  return authenticatedRequest<GroupBackgroundsResponse>('/groups/backgrounds', {
    method: 'GET',
  });
}

/**
 * BL-06: POST /api/groups
 * Strips undefined fields so backend Zod .strict() validation passes cleanly.
 */
export async function createGroup(
  payload: CreateGroupPayload,
): Promise<CreateGroupResponse> {
  const cleanBody: Record<string, unknown> = {
    name: payload.name.trim(),
  };

  if (payload.description !== undefined) {
    const trimmed =
      payload.description === null ? null : payload.description.trim();
    cleanBody.description = trimmed === '' ? null : trimmed;
  }

  if (payload.start_date) {
    cleanBody.start_date = payload.start_date;
  }

  if (payload.end_date !== undefined) {
    cleanBody.end_date = payload.end_date || null;
  }

  if (payload.background_id !== undefined) {
    cleanBody.background_id = payload.background_id;
  }

  if (payload.member_ids !== undefined) {
    cleanBody.member_ids = payload.member_ids;
  }

  return authenticatedRequest<CreateGroupResponse>('/groups', {
    method: 'POST',
    body: cleanBody,
  });
}
