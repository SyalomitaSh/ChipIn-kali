import { useCallback, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BalanceCard from '@/components/home/BalanceCard';
import FriendsSection from '@/components/home/FriendsSection';
import GroupsSection from '@/components/home/GroupsSection';
import HomeHeader from '@/components/home/HomeHeader';
import { BrandGradient, ThemeColors } from '@/constants/theme';
import { ApiError } from '@/services/api';
import {
  getGroupBackgrounds,
  getMyGroups,
  type MyGroupSummary,
} from '@/services/group.service';
import { saveGroupJoinCodesFromList } from '@/services/invite.service';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [groups, setGroups] = useState<MyGroupSummary[]>([]);
  const [backgroundUrlMap, setBackgroundUrlMap] = useState<
    Record<string, string>
  >({});
  const [isLoadingGroups, setIsLoadingGroups] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const fetchHomeGroups = useCallback(
    async (mode: 'initial' | 'focus' | 'refresh') => {
      if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setIsLoadingGroups(true);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
      }

      setGroupsError(null);

      try {
        const [groupsResult, backgroundsResult] = await Promise.allSettled([
          getMyGroups(),
          getGroupBackgrounds(),
        ]);

        if (backgroundsResult.status === 'fulfilled') {
          const nextMap: Record<string, string> = {};
          for (const bg of backgroundsResult.value.data?.backgrounds ?? []) {
            nextMap[bg.id] = bg.image_url;
          }
          setBackgroundUrlMap(nextMap);
        }

        if (groupsResult.status === 'rejected') {
          throw groupsResult.reason;
        }

        const nextGroups = groupsResult.value.data?.groups ?? [];
        setGroups(nextGroups);
        saveGroupJoinCodesFromList(nextGroups);
        hasLoadedOnceRef.current = true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          router.replace('/(auth)/login');
          return;
        }

        const message =
          error instanceof ApiError
            ? error.message
            : 'Unable to load your groups right now.';
        setGroupsError(message);
      } finally {
        setIsLoadingGroups(false);
        setIsRefreshing(false);
      }
    },
    [router],
  );

  // Auto-refresh whenever Home regains focus (e.g. immediately after creating a group in BL-06)
  useFocusEffect(
    useCallback(() => {
      fetchHomeGroups(hasLoadedOnceRef.current ? 'focus' : 'initial');
    }, [fetchHomeGroups]),
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient
        colors={BrandGradient.colors}
        locations={BrandGradient.locations}
        start={BrandGradient.start}
        end={BrandGradient.end}
        style={[
          styles.headerBackground,
          { paddingTop: insets.top + 16 },
        ]}
      >
        <HomeHeader />
        <BalanceCard />
      </LinearGradient>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => fetchHomeGroups('refresh')}
            colors={[ThemeColors.primary]}
            tintColor={ThemeColors.primary}
          />
        }
      >
        <FriendsSection />
        <GroupsSection
          groups={groups}
          backgroundUrlMap={backgroundUrlMap}
          isLoading={isLoadingGroups}
          error={groupsError}
          onRetry={() => fetchHomeGroups('initial')}
          onCreateGroup={() => router.push('/(groups)/create')}
          onViewAll={() => router.navigate('/(tabs)/groups')}
          onPressGroup={(group) =>
            router.push({
              pathname: '/(groups)/[groupId]',
              params: {
                groupId: group.id,
                name: group.name,
                ...(group.join_code ? { joinCode: group.join_code } : {}),
              },
            })
          }
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ThemeColors.backgroundHome,
  },
  headerBackground: {
    paddingBottom: 22,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  content: {
    flex: 1,
    backgroundColor: ThemeColors.backgroundHome,
  },
  contentContainer: {
    paddingBottom: 48,
  },
});
