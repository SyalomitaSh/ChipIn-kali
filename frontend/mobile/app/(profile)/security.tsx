import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import GradientHeader from '@/components/ui/GradientHeader';
import {
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';

export default function SecurityScreen() {
  const router = useRouter();

  const handleChangePassword = () => {
    Alert.alert(
      'Change Password',
      'Password update will be available once the backend password change endpoint is ready.',
    );
  };

  return (
    <View style={styles.container}>
      <GradientHeader
        title="Security & password"
        onBack={() => router.back()}
        titleFontSize={18}
      />

      <View style={styles.contentPanel}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.introSection}>
            <Text style={styles.heading}>Keep your account secure</Text>
            <Text style={styles.subtitle}>
              Change the password you use to sign in to ChipIn.
            </Text>
          </View>

          <Text style={styles.sectionLabel}>SIGN-IN</Text>

          <Pressable
            onPress={handleChangePassword}
            style={({ pressed }) => [
              styles.actionCard,
              pressed && styles.actionCardPressed,
            ]}
            accessibilityRole="button"
          >
            <View style={styles.actionLeft}>
              <View style={styles.iconCircle}>
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color={ThemeColors.primary}
                />
              </View>
              <View style={styles.actionTextGroup}>
                <Text style={styles.actionTitle}>Change password</Text>
                <Text style={styles.actionSubtitle}>
                  Update your sign-in password
                </Text>
              </View>
            </View>

            <Ionicons
              name="chevron-forward"
              size={18}
              color={ThemeColors.textMuted}
            />
          </Pressable>

          <View style={styles.tipBox}>
            <Text style={styles.tipText}>
              Use a unique password with at least 8 characters.
            </Text>
          </View>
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
    paddingTop: 24,
    paddingBottom: 32,
  },
  introSection: {
    marginBottom: 22,
  },
  heading: {
    fontFamily: FontFamilies.bold,
    fontSize: 20,
    lineHeight: 27,
    color: ThemeColors.textPrimary,
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    color: ThemeColors.textSecondary,
    marginTop: 4,
  },
  sectionLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: ThemeColors.textMuted,
    marginBottom: 10,
  },
  actionCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    paddingHorizontal: 16,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionCardPressed: {
    opacity: 0.78,
  },
  actionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: ThemeColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextGroup: {
    flex: 1,
  },
  actionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: ThemeColors.textPrimary,
  },
  actionSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    marginTop: 2,
  },
  tipBox: {
    marginTop: 14,
    backgroundColor: ThemeColors.primarySoft,
    borderRadius: Radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  tipText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: ThemeColors.textSecondary,
  },
});
