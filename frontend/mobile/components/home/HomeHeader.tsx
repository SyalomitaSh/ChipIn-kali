import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FontFamilies, Spacing, ThemeColors } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { resolveAvatarUrl } from '@/services/user.service';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning,';
  if (hour < 18) return 'Good Afternoon,';
  return 'Good Evening,';
}

function getInitials(name?: string | null): string {
  if (!name?.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function HomeHeader() {
  const { user } = useAuth();
  const displayName = user?.full_name || user?.username || 'User';
  const resolvedAvatar = resolveAvatarUrl(user?.avatar_url, user?.updated_at);

  return (
    <View style={styles.container}>
      <View style={styles.userSection}>
        {resolvedAvatar ? (
          <Image
            source={{ uri: resolvedAvatar }}
            style={styles.avatar}
          />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitials}>
              {getInitials(displayName)}
            </Text>
          </View>
        )}

        <View style={styles.userTextContainer}>
          <Text style={styles.greeting} numberOfLines={1}>
            {getGreeting()}
          </Text>

          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.notificationContainer,
          pressed && styles.notificationPressed,
        ]}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <Ionicons
          name="notifications"
          size={24}
          color={ThemeColors.textOnPrimary}
        />

        <View style={styles.notificationDot} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.screenHorizontal,
    gap: 12,
  },
  userSection: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  userTextContainer: {
    flex: 1,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ThemeColors.surfacePlaceholder,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
  },
  avatarFallback: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: FontFamilies.bold,
    fontSize: 14,
    color: ThemeColors.textOnPrimary,
  },
  greeting: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.82)',
  },
  name: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: ThemeColors.textOnPrimary,
  },
  notificationContainer: {
    position: 'relative',
    padding: 6,
  },
  notificationPressed: {
    opacity: 0.7,
  },
  notificationDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ThemeColors.notificationDot,
    borderWidth: 1,
    borderColor: ThemeColors.gradientStart,
  },
});
