import { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';

import GradientHeader from '@/components/ui/GradientHeader';
import MemberAvatar from '@/components/ui/MemberAvatar';
import {
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/api';
import { getMyProfile, resolveAvatarUrl } from '@/services/user.service';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut, updateUser } = useAuth();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const syncProfile = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setIsRefreshing(true);
      }

      try {
        const response = await getMyProfile();
        if (response.data?.user) {
          updateUser(response.data.user);
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          router.replace('/(auth)/login');
        }
      } finally {
        if (showRefreshIndicator) {
          setIsRefreshing(false);
        }
      }
    },
    [router, updateUser],
  );

  useFocusEffect(
    useCallback(() => {
      syncProfile(false);
    }, [syncProfile]),
  );

  const handleLogoutPress = () => {
    if (isLoggingOut) return;

    Alert.alert(
      'Log out',
      'Are you sure you want to log out from Chip-In?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsLoggingOut(true);
              await signOut();
              router.replace('/(auth)/login');
            } finally {
              setIsLoggingOut(false);
            }
          },
        },
      ],
    );
  };

  const handleComingSoon = (feature: string) => {
    Alert.alert(feature, `${feature} will be available in an upcoming update.`);
  };

  const displayName = user?.full_name || user?.username || 'User';
  const resolvedAvatar = resolveAvatarUrl(user?.avatar_url, user?.updated_at);

  return (
    <View style={styles.container}>
      <GradientHeader title="Settings" titleFontSize={18} />

      <View style={styles.contentPanel}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => syncProfile(true)}
              colors={[ThemeColors.primary]}
              tintColor={ThemeColors.primary}
            />
          }
        >
          {/* User avatar & name hero */}
          <View style={styles.heroSection}>
            <MemberAvatar
              uri={resolvedAvatar}
              name={displayName}
              seed={user?.id}
              size={76}
              borderWidth={3}
              borderColor={ThemeColors.surface}
            />
            <Text style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            {user?.username ? (
              <Text style={styles.userHandle} numberOfLines={1}>
                @{user.username}
              </Text>
            ) : null}
          </View>

          {/* ACCOUNT SECTION */}
          <View style={styles.menuSection}>
            <Text style={styles.sectionLabel}>ACCOUNT</Text>

            <Pressable
              onPress={() => router.push('/(profile)/personal-details')}
              style={({ pressed }) => [
                styles.menuRow,
                pressed && styles.menuRowPressed,
              ]}
              accessibilityRole="button"
            >
              <View style={styles.menuLeft}>
                <Ionicons
                  name="person-outline"
                  size={20}
                  color={ThemeColors.primary}
                />
                <Text style={styles.menuLabel}>Personal details</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={ThemeColors.textMuted}
              />
            </Pressable>

            <Pressable
              onPress={() => router.push('/(profile)/security')}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowLast,
                pressed && styles.menuRowPressed,
              ]}
              accessibilityRole="button"
            >
              <View style={styles.menuLeft}>
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color={ThemeColors.primary}
                />
                <Text style={styles.menuLabel}>Security & password</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={ThemeColors.textMuted}
              />
            </Pressable>
          </View>

          {/* PREFERENCES SECTION */}
          <View style={styles.menuSection}>
            <Text style={styles.sectionLabel}>PREFERENCES</Text>

            <Pressable
              onPress={() => handleComingSoon('Notifications')}
              style={({ pressed }) => [
                styles.menuRow,
                pressed && styles.menuRowPressed,
              ]}
              accessibilityRole="button"
            >
              <View style={styles.menuLeft}>
                <Ionicons
                  name="notifications-outline"
                  size={20}
                  color={ThemeColors.primary}
                />
                <Text style={styles.menuLabel}>Notifications</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={ThemeColors.textMuted}
              />
            </Pressable>

            <Pressable
              onPress={() => handleComingSoon('Help & support')}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowLast,
                pressed && styles.menuRowPressed,
              ]}
              accessibilityRole="button"
            >
              <View style={styles.menuLeft}>
                <Ionicons
                  name="help-circle-outline"
                  size={20}
                  color={ThemeColors.primary}
                />
                <Text style={styles.menuLabel}>Help & support</Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={ThemeColors.textMuted}
              />
            </Pressable>
          </View>

          {/* LOG OUT */}
          <View style={styles.logoutSection}>
            <Pressable
              onPress={handleLogoutPress}
              disabled={isLoggingOut}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowLast,
                pressed && styles.menuRowPressed,
                isLoggingOut && styles.disabledRow,
              ]}
              accessibilityRole="button"
            >
              <View style={styles.menuLeft}>
                <Ionicons
                  name="log-out-outline"
                  size={20}
                  color={ThemeColors.danger}
                />
                <Text style={styles.logoutLabel}>
                  {isLoggingOut ? 'Logging out...' : 'Log out'}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={ThemeColors.danger}
              />
            </Pressable>
          </View>

          <Text style={styles.footerTagline}>
            ChipIn · Split fairly. Stay connected.
          </Text>
        </ScrollView>
      </View>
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
    paddingTop: 28,
    paddingBottom: 56,
    flexGrow: 1,
  },
  heroSection: {
    alignItems: 'center',
    marginBottom: 28,
  },
  userName: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    lineHeight: 23,
    color: ThemeColors.textPrimary,
    marginTop: 12,
  },
  userHandle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    marginTop: 2,
  },
  menuSection: {
    marginBottom: 22,
  },
  sectionLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: ThemeColors.textMuted,
    marginBottom: 8,
  },
  menuRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  menuRowLast: {
    borderBottomWidth: 0,
  },
  menuRowPressed: {
    opacity: 0.72,
  },
  disabledRow: {
    opacity: 0.5,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  logoutSection: {
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
    paddingTop: 6,
    marginBottom: 24,
  },
  logoutLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    color: ThemeColors.danger,
  },
  footerTagline: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
    textAlign: 'center',
    marginTop: 'auto',
    paddingTop: 16,
  },
});
