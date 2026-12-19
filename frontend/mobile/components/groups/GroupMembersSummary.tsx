import { Pressable, StyleSheet, Text, View } from 'react-native';

import MemberAvatar from '@/components/ui/MemberAvatar';
import { FontFamilies, ThemeColors } from '@/constants/theme';
import type { GroupMemberItem } from '@/services/group.service';

type GroupMembersSummaryProps = {
  members: GroupMemberItem[];
  totalMembers?: number;
  maxVisible?: number;
  variant?: 'row' | 'centered';
  groupName?: string;
  onPress?: () => void;
};

export default function GroupMembersSummary({
  members,
  totalMembers,
  maxVisible = 5,
  variant = 'row',
  groupName,
  onPress,
}: GroupMembersSummaryProps) {
  const count = totalMembers ?? members.length;
  const memberCountLabel = count === 1 ? '1 member' : `${count} members`;
  const hasOverflow = count > maxVisible;
  const visibleMembers = hasOverflow
    ? members.slice(0, maxVisible - 1)
    : members.slice(0, maxVisible);
  const overflowCount = Math.max(count - visibleMembers.length, 0);

  const avatarSize = variant === 'centered' ? 44 : 32;
  const overlapOffset = variant === 'centered' ? -12 : -10;

  const avatarStack = (
    <View style={styles.avatarContainer}>
      {visibleMembers.map((member, index) => (
        <MemberAvatar
          key={member.id}
          uri={member.avatar_url}
          name={member.full_name || member.username || 'Member'}
          seed={member.user_id}
          size={avatarSize}
          borderWidth={2}
          borderColor={ThemeColors.background}
          style={{
            marginLeft: index === 0 ? 0 : overlapOffset,
            zIndex: visibleMembers.length - index,
          }}
        />
      ))}

      {hasOverflow && overflowCount > 0 ? (
        <View
          style={[
            styles.overflowAvatar,
            {
              width: avatarSize,
              height: avatarSize,
              borderRadius: avatarSize / 2,
              marginLeft: visibleMembers.length === 0 ? 0 : overlapOffset,
            },
          ]}
        >
          <Text style={styles.overflowText}>+{overflowCount}</Text>
        </View>
      ) : null}
    </View>
  );

  if (variant === 'centered') {
    return (
      <View style={styles.centeredContainer}>
        {avatarStack}

        {groupName ? (
          <Text style={styles.centeredGroupName} numberOfLines={2}>
            {groupName}
          </Text>
        ) : null}

        <Text style={styles.centeredMemberCount}>{memberCountLabel}</Text>
      </View>
    );
  }

  const rowContent = (
    <View style={styles.rowContainer}>
      {avatarStack}
      <Text style={styles.memberCount}>{memberCountLabel}</Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`View group settings, ${memberCountLabel}`}
      >
        {rowContent}
      </Pressable>
    );
  }

  return rowContent;
}

const styles = StyleSheet.create({
  rowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 16,
  },
  centeredContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  centeredGroupName: {
    fontFamily: FontFamilies.bold,
    fontSize: 19,
    lineHeight: 25,
    color: ThemeColors.textPrimary,
    textAlign: 'center',
    marginTop: 12,
  },
  centeredMemberCount: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    marginTop: 3,
  },
  avatarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  overflowAvatar: {
    backgroundColor: ThemeColors.primarySoft,
    borderWidth: 2,
    borderColor: ThemeColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overflowText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: ThemeColors.primary,
  },
  memberCount: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textSecondary,
  },
  pressed: {
    opacity: 0.78,
  },
});
