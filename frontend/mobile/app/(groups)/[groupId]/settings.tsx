import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import GroupMembersList from '@/components/groups/GroupMembersList';
import GroupMembersSummary from '@/components/groups/GroupMembersSummary';
import InviteGroupModal from '@/components/groups/InviteGroupModal';
import AppButton from '@/components/ui/AppButton';
import GradientHeader from '@/components/ui/GradientHeader';
import {
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/api';
import {
  getGroupMembers,
  type GroupMemberItem,
} from '@/services/group.service';
import {
  getCachedGroupJoinCode,
  normalizeJoinCode,
} from '@/services/invite.service';

type AccessBlockedState = {
  title: string;
  message: string;
  icon: keyof typeof Ionicons.glyphMap;
};

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function GroupSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    name?: string | string[];
    joinCode?: string | string[];
  }>();

  const groupId = getFirstParam(params.groupId);
  const displayGroupName = getFirstParam(params.name) || 'Group';
  const paramJoinCode = getFirstParam(params.joinCode);

  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [totalMembers, setTotalMembers] = useState(0);
  const [joinCode, setJoinCode] = useState<string | null>(
    paramJoinCode ? normalizeJoinCode(paramJoinCode) : null,
  );
  const [isInviteModalVisible, setIsInviteModalVisible] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accessBlocked, setAccessBlocked] =
    useState<AccessBlockedState | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const fetchMembers = useCallback(
    async (mode: 'initial' | 'focus' | 'refresh') => {
      if (!groupId) {
        setAccessBlocked({
          title: 'Invalid Group',
          message: 'Group ID is missing or invalid.',
          icon: 'alert-circle-outline',
        });
        setIsLoading(false);
        return;
      }

      if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
      }

      setError(null);
      setAccessBlocked(null);

      try {
        const response = await getGroupMembers(groupId);
        const list = response.data?.members ?? [];
        setMembers(list);
        setTotalMembers(response.data?.total_members ?? list.length);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 401 || err.code === 'UNAUTHORIZED') {
            Alert.alert(
              'Session Expired',
              'Please sign in again to continue.',
              [
                {
                  text: 'OK',
                  onPress: () => router.replace('/(auth)/login'),
                },
              ],
            );
            return;
          }

          if (err.code === 'FORBIDDEN' || err.status === 403) {
            setMembers([]);
            setTotalMembers(0);
            setAccessBlocked(
              err.code === 'GROUP_ACCESS_INACTIVE'
                ? {
                    title: 'Membership Inactive',
                    message:
                      'Your membership in this group is not active. Only active members can view group settings.',
                    icon: 'lock-closed-outline',
                  }
                : {
                    title: 'Access Restricted',
                    message:
                      'You are not a member of this group. Only active group members can view this page.',
                    icon: 'lock-closed-outline',
                  },
            );
            return;
          }

          if (err.code === 'INVALID_GROUP_ID') {
            setMembers([]);
            setTotalMembers(0);
            setAccessBlocked({
              title: 'Invalid Group',
              message: 'The requested group ID format is not valid.',
              icon: 'alert-circle-outline',
            });
            return;
          }

          setError(err.message);
        } else {
          setError('Unable to load group members right now.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [groupId, router],
  );

  useFocusEffect(
    useCallback(() => {
      fetchMembers(hasLoadedOnceRef.current ? 'focus' : 'initial');

      if (!paramJoinCode && groupId) {
        getCachedGroupJoinCode(groupId).then((cached) => {
          if (cached) {
            setJoinCode(cached);
          }
        });
      }
    }, [fetchMembers, groupId, paramJoinCode]),
  );

  const handleManageMembers = () => {
    Alert.alert(
      'Manage Members',
      'Member role management will be available in an upcoming update.',
    );
  };

  const handleAddMember = () => {
    setIsInviteModalVisible(true);
  };

  const handleLeaveGroup = () => {
    Alert.alert(
      'Leave Group',
      'Leaving a group will be available once settlement & leave endpoints are ready.',
    );
  };

  return (
    <View style={styles.container}>
      <GradientHeader
        title="Group Settings"
        onBack={() => router.back()}
        titleFontSize={18}
      />

      <View style={styles.contentPanel}>
        {accessBlocked ? (
          <View style={styles.centeredState}>
            <View style={styles.blockedIconCircle}>
              <Ionicons
                name={accessBlocked.icon}
                size={30}
                color={ThemeColors.danger}
              />
            </View>
            <Text style={styles.stateTitle}>{accessBlocked.title}</Text>
            <Text style={styles.stateSubtitle}>{accessBlocked.message}</Text>
            <AppButton
              title="Back"
              variant="primary"
              size="medium"
              onPress={() => router.back()}
              style={styles.stateButton}
            />
          </View>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom, 24) + 16 },
            ]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => fetchMembers('refresh')}
                colors={[ThemeColors.primary]}
                tintColor={ThemeColors.primary}
              />
            }
          >
            {isLoading && members.length === 0 ? (
              <View style={styles.centeredState}>
                <ActivityIndicator size="large" color={ThemeColors.primary} />
                <Text style={styles.stateSubtitle}>
                  Loading group members...
                </Text>
              </View>
            ) : error && members.length === 0 ? (
              <View style={styles.centeredState}>
                <View style={styles.blockedIconCircle}>
                  <Ionicons
                    name="cloud-offline-outline"
                    size={28}
                    color={ThemeColors.danger}
                  />
                </View>
                <Text style={styles.stateTitle}>Unable to load members</Text>
                <Text style={styles.stateSubtitle}>{error}</Text>
                <AppButton
                  title="Try Again"
                  variant="outline"
                  size="small"
                  onPress={() => fetchMembers('initial')}
                  style={styles.stateButton}
                />
              </View>
            ) : (
              <>
                {/* Group avatar stack + name + member count */}
                <GroupMembersSummary
                  members={members}
                  totalMembers={totalMembers}
                  variant="centered"
                  groupName={displayGroupName}
                />

                {error ? (
                  <View style={styles.inlineWarning}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={16}
                      color={ThemeColors.danger}
                    />
                    <Text style={styles.inlineWarningText} numberOfLines={2}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                {/* Members list with Owner/Admin badge */}
                <GroupMembersList
                  members={members}
                  currentUserId={user?.id}
                  mode="settings"
                  onPressManage={handleManageMembers}
                />

                {/* Group action items */}
                <View style={styles.actionsSection}>
                  <Pressable
                    onPress={handleAddMember}
                    style={({ pressed }) => [
                      styles.actionRow,
                      pressed && styles.actionRowPressed,
                    ]}
                    accessibilityRole="button"
                  >
                    <View style={styles.actionLeft}>
                      <Ionicons
                        name="add"
                        size={21}
                        color={ThemeColors.primary}
                      />
                      <Text style={styles.actionLabel}>Add member</Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={ThemeColors.textMuted}
                    />
                  </Pressable>

                  <View style={styles.actionRow}>
                    <View style={styles.actionLeft}>
                      <Ionicons
                        name="notifications-outline"
                        size={20}
                        color={ThemeColors.primary}
                      />
                      <Text style={styles.actionLabel}>Notifications</Text>
                    </View>
                    <Switch
                      value={notificationsEnabled}
                      onValueChange={setNotificationsEnabled}
                      trackColor={{
                        false: '#CBD6DF',
                        true: ThemeColors.primary,
                      }}
                      thumbColor={ThemeColors.surface}
                    />
                  </View>

                  <Pressable
                    onPress={handleLeaveGroup}
                    style={({ pressed }) => [
                      styles.actionRow,
                      styles.actionRowLast,
                      pressed && styles.actionRowPressed,
                    ]}
                    accessibilityRole="button"
                  >
                    <View style={styles.actionLeft}>
                      <Ionicons
                        name="log-out-outline"
                        size={20}
                        color={ThemeColors.danger}
                      />
                      <Text style={styles.leaveText}>Leave group</Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={ThemeColors.danger}
                    />
                  </Pressable>
                </View>

                <Text style={styles.footerNote}>
                  Settle outstanding payments before leaving.
                </Text>
              </>
            )}
          </ScrollView>
        )}
      </View>

      {/* BL-05: Invite to Group Modal (QR + Invite Link) */}
      <InviteGroupModal
        visible={isInviteModalVisible}
        groupName={displayGroupName}
        joinCode={joinCode}
        onClose={() => setIsInviteModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ThemeColors.gradientEnd,
  },
  contentPanel: {
    flex: 1,
    marginTop: -24,
    backgroundColor: ThemeColors.background,
    borderTopLeftRadius: Radius.panel,
    borderTopRightRadius: Radius.panel,
    overflow: 'hidden',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 26,
    flexGrow: 1,
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
    gap: 10,
  },
  blockedIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: ThemeColors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 16,
    color: ThemeColors.textPrimary,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  stateButton: {
    marginTop: 8,
    width: 'auto',
    minWidth: 160,
    paddingHorizontal: 24,
  },
  inlineWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ThemeColors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
    marginBottom: 14,
  },
  inlineWarningText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  actionsSection: {
    marginTop: 18,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
    paddingTop: 6,
  },
  actionRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  actionRowLast: {
    borderBottomWidth: 0,
  },
  actionRowPressed: {
    opacity: 0.72,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  leaveText: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.danger,
  },
  footerNote: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.textMuted,
    textAlign: 'center',
    marginTop: 22,
  },
});
