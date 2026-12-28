import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import AddBillButton from '@/components/groups/AddBillButton';
import GroupHeader from '@/components/groups/GroupHeader';
import GroupMembersList from '@/components/groups/GroupMembersList';
import GroupMembersSummary from '@/components/groups/GroupMembersSummary';
import GroupTabs, { type GroupTabKey } from '@/components/groups/GroupTabs';
import OutstandingBalanceCard from '@/components/groups/OutstandingBalanceCard';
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

type AccessBlockedState = {
  title: string;
  message: string;
  icon: keyof typeof Ionicons.glyphMap;
};

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function GroupDetailScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    name?: string | string[];
    joinCode?: string | string[];
  }>();

  const groupId = getFirstParam(params.groupId);
  const displayGroupName = getFirstParam(params.name) || 'Group';
  const paramJoinCode = getFirstParam(params.joinCode);

  const [activeTab, setActiveTab] = useState<GroupTabKey>('status');
  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [totalMembers, setTotalMembers] = useState(0);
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
              'Please sign in again to view this group.',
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
                      'Your membership in this group is not active. Only active members can view the member list.',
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
    }, [fetchMembers]),
  );

  const handleOpenSettings = () => {
    router.push({
      pathname: '/(groups)/[groupId]/settings',
      params: {
        groupId,
        name: displayGroupName,
        ...(paramJoinCode ? { joinCode: paramJoinCode } : {}),
      },
    });
  };

  const handleSettleUp = () => {
    Alert.alert(
      'Settle Up',
      'Payment settlement will be available once bills & transactions are connected.',
    );
  };

  const handleAddBill = () => {
    router.push({
      pathname: '/(transactions)/new',
      params: {
        groupId,
        groupName: displayGroupName,
      },
    });
  };

  // Dedicated BL-04 access blocked view (403 FORBIDDEN / GROUP_ACCESS_INACTIVE / 400 INVALID_GROUP_ID)
  if (accessBlocked) {
    return (
      <View style={styles.container}>
        <GradientHeader
          title={displayGroupName}
          onBack={() => router.back()}
          titleFontSize={18}
        />

        <View style={styles.contentPanel}>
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
              title="Back to Groups"
              variant="primary"
              size="medium"
              onPress={() => router.back()}
              style={styles.stateButton}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <GroupHeader
        groupName={displayGroupName}
        onBack={() => router.back()}
        onSettings={handleOpenSettings}
      />

      {/* CONTENT PANEL */}
      <View style={styles.contentPanel}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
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
              <Text style={styles.stateSubtitle}>Loading group details...</Text>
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
              <OutstandingBalanceCard
                balance={0}
                onSettleUp={handleSettleUp}
              />

              <GroupMembersSummary
                members={members}
                totalMembers={totalMembers}
                variant="row"
                onPress={handleOpenSettings}
              />

              <GroupTabs
                activeTab={activeTab}
                onChangeTab={setActiveTab}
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

              {activeTab === 'status' ? (
                <GroupMembersList
                  members={members}
                  currentUserId={user?.id}
                  mode="status"
                />
              ) : (
                <View style={styles.activityEmptyBox}>
                  <View style={styles.activityIconCircle}>
                    <Ionicons
                      name="receipt-outline"
                      size={24}
                      color={ThemeColors.primary}
                    />
                  </View>
                  <Text style={styles.stateTitle}>No activity yet</Text>
                  <Text style={styles.stateSubtitle}>
                    Bills and shared expenses for this group will appear here.
                  </Text>
                </View>
              )}
            </>
          )}
        </ScrollView>

        {/* BOTTOM ADD BILL CTA */}
        <AddBillButton onPress={handleAddBill} disabled={isLoading} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ThemeColors.background,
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
    paddingTop: 22,
    paddingBottom: 28,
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
  activityIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: ThemeColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  activityEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    gap: 8,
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
    minWidth: 164,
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
});
