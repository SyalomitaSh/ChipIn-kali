import { Pressable, StyleSheet, Text, View } from 'react-native';

import MemberAvatar from '@/components/ui/MemberAvatar';
import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';
import type { GroupMemberItem } from '@/services/group.service';

type GroupMembersListProps = {
  members: GroupMemberItem[];
  currentUserId?: string | null;
  mode?: 'status' | 'settings';
  onPressManage?: () => void;
};

function getRoleBadgeMeta(member: GroupMemberItem): {
  label: string;
  isPrimaryBadge: boolean;
} | null {
  if (member.role === 'owner') {
    return { label: 'Owner', isPrimaryBadge: true };
  }
  if (member.role === 'admin' || member.is_admin) {
    return { label: 'Admin', isPrimaryBadge: true };
  }
  return null;
}

export default function GroupMembersList({
  members,
  currentUserId,
  mode = 'status',
  onPressManage,
}: GroupMembersListProps) {
  return (
    <View style={styles.container}>
      {/* Section header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Members</Text>

        {mode === 'settings' && onPressManage ? (
          <Pressable
            onPress={onPressManage}
            hitSlop={8}
            style={({ pressed }) => [pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.manageAction}>Manage</Text>
          </Pressable>
        ) : (
          <Text style={styles.headerCaption}>Role</Text>
        )}
      </View>

      {members.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No active members in this group.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {members.map((member, index) => {
            const isCurrentUser =
              Boolean(currentUserId) && member.user_id === currentUserId;
            const resolvedName =
              member.full_name?.trim() ||
              member.username?.trim() ||
              'Unknown Member';
            const displayName = isCurrentUser ? 'You' : resolvedName;
            const roleBadge = getRoleBadgeMeta(member);
            const isLast = index === members.length - 1;

            return (
              <View
                key={member.id}
                style={[styles.memberRow, isLast && styles.memberRowLast]}
              >
                <View style={styles.memberLeft}>
                  <MemberAvatar
                    uri={member.avatar_url}
                    name={resolvedName}
                    seed={member.user_id}
                    size={40}
                  />

                  <View style={styles.nameBlock}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {displayName}
                    </Text>

                    {member.username ? (
                      <Text style={styles.memberUsername} numberOfLines={1}>
                        @{member.username}
                        {isCurrentUser && member.full_name
                          ? ` · ${member.full_name}`
                          : ''}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.memberRight}>
                  {roleBadge ? (
                    <View
                      style={[
                        styles.rolePill,
                        member.role === 'owner'
                          ? styles.ownerPill
                          : styles.adminPill,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rolePillText,
                          member.role === 'owner'
                            ? styles.ownerPillText
                            : styles.adminPillText,
                        ]}
                      >
                        {roleBadge.label}
                      </Text>
                    </View>
                  ) : mode === 'status' ? (
                    <Text style={styles.memberRoleText}>Member</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    lineHeight: 21,
    color: ThemeColors.textPrimary,
  },
  headerCaption: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.textMuted,
  },
  manageAction: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.primary,
  },
  pressed: {
    opacity: 0.7,
  },
  list: {
    width: '100%',
  },
  memberRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
    gap: 12,
  },
  memberRowLast: {
    borderBottomWidth: 0,
  },
  memberLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nameBlock: {
    flex: 1,
  },
  memberName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: ThemeColors.textPrimary,
  },
  memberUsername: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
    color: ThemeColors.textSecondary,
    marginTop: 1,
  },
  memberRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rolePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  ownerPill: {
    backgroundColor: ThemeColors.primarySoft,
  },
  adminPill: {
    backgroundColor: ThemeColors.primarySoft,
  },
  rolePillText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
  },
  ownerPillText: {
    color: ThemeColors.primary,
  },
  adminPillText: {
    color: ThemeColors.accentTeal,
  },
  memberRoleText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textMuted,
  },
  emptyBox: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    color: ThemeColors.textSecondary,
  },
});
