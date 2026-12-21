import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BrandGradient,
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/api';
import {
  getJoinGroupPreview,
  joinGroupByCode,
  type JoinGroupPreviewResponse,
} from '@/services/group.service';
import {
  clearPendingJoinCode,
  extractJoinCode,
  saveGroupJoinCode,
  savePendingJoinCode,
} from '@/services/invite.service';

const BL05_COLORS = {
  primary: ThemeColors.primary,
  primaryDark: ThemeColors.primaryDark,
  primarySoft: ThemeColors.primarySoft,
  border: ThemeColors.border,
  divider: ThemeColors.divider,
  background: ThemeColors.background,
  surface: ThemeColors.surface,
  textPrimary: ThemeColors.textPrimary,
  textSecondary: ThemeColors.textSecondary,
  textMuted: ThemeColors.textMuted,
  danger: ThemeColors.danger,
  dangerSoft: ThemeColors.dangerSoft,
  success: '#1E7E4E',
  successSoft: '#E3F6EC',
} as const;

type JoinErrorState = {
  title: string;
  message: string;
  isExpired?: boolean;
};

type JoinGroupScreenViewProps = {
  initialCode?: string;
  isDeepLink?: boolean;
};

function getGroupInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : 'G';
}

function formatExpiryDate(expiresAt: string | null): string {
  if (!expiresAt) return 'No expiration';

  const parsed = new Date(expiresAt);
  if (Number.isNaN(parsed.getTime())) return 'Active invitation';

  return `Valid until ${parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}`;
}

function mapJoinApiError(err: unknown): JoinErrorState {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'INVALID_JOIN_CODE':
        return {
          title: 'Invalid Invite Code',
          message:
            "This invite link or code doesn't match any group. Double-check the code and try again.",
        };
      case 'JOIN_CODE_EXPIRED':
        return {
          title: 'Invite Link Expired',
          message:
            'This invite link has expired. Ask a group member to share a valid invite link.',
          isExpired: true,
        };
      case 'VALIDATION_ERROR':
        return {
          title: 'Invalid Code Format',
          message:
            err.message ||
            'Invite codes must be 6–30 letters or numbers. Paste the full invite link or code.',
        };
      case 'USER_PROFILE_NOT_FOUND':
        return {
          title: 'Account Profile Missing',
          message:
            'Your user profile could not be found. Please sign in again and retry.',
        };
      default:
        return {
          title: 'Unable to Process Invite',
          message: err.message || 'Something went wrong. Please try again.',
        };
    }
  }

  return {
    title: 'Connection Error',
    message: 'Unable to reach the server. Check your connection and try again.',
  };
}

export default function JoinGroupScreenView({
  initialCode,
  isDeepLink = false,
}: JoinGroupScreenViewProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [inputValue, setInputValue] = useState(initialCode?.trim() ?? '');
  const [preview, setPreview] = useState<
    JoinGroupPreviewResponse['data'] | null
  >(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [errorState, setErrorState] = useState<JoinErrorState | null>(null);

  const lookupRequestIdRef = useRef(0);
  const lastAutoLookupCodeRef = useRef<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    if (isAuthenticated) {
      router.replace('/(tabs)');
    } else {
      router.replace('/(auth)/login');
    }
  };

  const navigateToGroupDetail = useCallback(
    (groupId: string, groupName: string, joinCode: string) => {
      const target = {
        pathname: '/(groups)/[groupId]' as const,
        params: {
          groupId,
          name: groupName,
          joinCode,
        },
      };

      if (!isDeepLink && router.canGoBack()) {
        router.replace(target);
        return;
      }

      router.replace('/(tabs)');
      setTimeout(() => {
        router.push(target);
      }, 80);
    },
    [isDeepLink, router],
  );

  const lookupInvite = useCallback(async (rawInput: string) => {
    Keyboard.dismiss();

    const extracted = extractJoinCode(rawInput);
    if (!extracted) {
      setPreview(null);
      setErrorState({
        title: 'Invalid Code or Link',
        message:
          'Enter a valid 6–30 character invite code or paste a Chip-In invite link (e.g. chipin.app/join/CODE).',
      });
      return;
    }

    const requestId = ++lookupRequestIdRef.current;
    setIsLookingUp(true);
    setErrorState(null);
    setPreview(null);

    try {
      const response = await getJoinGroupPreview(extracted);
      if (requestId !== lookupRequestIdRef.current) return;

      setPreview(response.data);
    } catch (err) {
      if (requestId !== lookupRequestIdRef.current) return;
      setErrorState(mapJoinApiError(err));
    } finally {
      if (requestId === lookupRequestIdRef.current) {
        setIsLookingUp(false);
      }
    }
  }, []);

  // Auto-lookup when arriving via deep link (/join/:joinCode) or with initialCode
  useEffect(() => {
    const trimmed = initialCode?.trim();
    if (!trimmed) return;
    if (lastAutoLookupCodeRef.current === trimmed) return;

    lastAutoLookupCodeRef.current = trimmed;
    setInputValue(trimmed);
    lookupInvite(trimmed);
  }, [initialCode, lookupInvite]);

  const handlePasteFromClipboard = async () => {
    try {
      const pasted = await Clipboard.getStringAsync();
      if (!pasted?.trim()) {
        Alert.alert('Clipboard Empty', 'Copy an invite link or code first.');
        return;
      }

      const cleaned = pasted.trim();
      setInputValue(cleaned);
      setErrorState(null);
      await lookupInvite(cleaned);
    } catch {
      Alert.alert(
        'Paste Failed',
        'Unable to read clipboard. Please type or paste the invite manually.',
      );
    }
  };

  const handleClearInput = () => {
    setInputValue('');
    setPreview(null);
    setErrorState(null);
  };

  const handleJoinGroup = async () => {
    if (!preview || isJoining) return;

    const joinCode = preview.invitation.join_code;

    // AC #5: Unauthenticated user -> persist pending join code and redirect to login
    if (!isAuthenticated) {
      await savePendingJoinCode(joinCode);
      router.push('/(auth)/login');
      return;
    }

    try {
      setIsJoining(true);
      setErrorState(null);

      const response = await joinGroupByCode(joinCode);
      const { group, already_member, message } = response.data;

      await saveGroupJoinCode(group.id, joinCode);
      await clearPendingJoinCode();

      if (already_member) {
        // AC #4: User already in group is not duplicated
        Alert.alert(
          'Already a Member',
          message || `You are already a member of ${group.name}.`,
          [
            {
              text: 'Open Group',
              onPress: () => navigateToGroupDetail(group.id, group.name, joinCode),
            },
          ],
        );
        return;
      }

      // AC #2: Valid code automatically adds user to group
      Alert.alert(
        'Joined Group!',
        message || `You have successfully joined ${group.name}.`,
        [
          {
            text: 'Open Group',
            onPress: () => navigateToGroupDetail(group.id, group.name, joinCode),
          },
        ],
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await savePendingJoinCode(joinCode);
        Alert.alert(
          'Sign In Required',
          'Please sign in to join this group automatically.',
          [
            {
              text: 'Sign In',
              onPress: () => router.replace('/(auth)/login'),
            },
          ],
        );
        return;
      }

      const mapped = mapJoinApiError(err);
      setErrorState(mapped);

      if (
        err instanceof ApiError &&
        (err.code === 'INVALID_JOIN_CODE' || err.code === 'JOIN_CODE_EXPIRED')
      ) {
        setPreview(null);
      }
    } finally {
      setIsJoining(false);
    }
  };

  const handleAuthRedirect = async (target: '/(auth)/login' | '/(auth)/register') => {
    if (!preview) return;
    await savePendingJoinCode(preview.invitation.join_code);
    router.push(target);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {/* Brand Linear Gradient Header */}
      <LinearGradient
        colors={BrandGradient.colors}
        locations={BrandGradient.locations}
        start={BrandGradient.start}
        end={BrandGradient.end}
        style={[styles.header, { paddingTop: insets.top + 18 }]}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.buttonPressed,
            ]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={BL05_COLORS.textPrimary}
            />
          </Pressable>

          <Text style={styles.headerTitle}>Join Group</Text>

          <View style={styles.headerSpacer} />
        </View>

        <Text style={styles.headerSubtitle}>
          Paste an invite link or enter a group code to preview and join.
        </Text>
      </LinearGradient>

      {/* Main Rounded Panel */}
      <KeyboardAvoidingView
        style={styles.panelWrapper}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 20 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Invite Input Card */}
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>Invite Link or Code</Text>

            <View style={styles.inputRow}>
              <Ionicons
                name="link-outline"
                size={18}
                color={BL05_COLORS.primary}
              />

              <TextInput
                value={inputValue}
                onChangeText={(text) => {
                  setInputValue(text);
                  if (errorState) setErrorState(null);
                }}
                onSubmitEditing={() => lookupInvite(inputValue)}
                placeholder="chipin.app/join/CODE or CODE"
                placeholderTextColor={BL05_COLORS.textMuted}
                style={styles.textInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                editable={!isLookingUp && !isJoining}
              />

              {inputValue.length > 0 ? (
                <Pressable
                  onPress={handleClearInput}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear invite input"
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={BL05_COLORS.textMuted}
                  />
                </Pressable>
              ) : (
                <Pressable
                  onPress={handlePasteFromClipboard}
                  style={({ pressed }) => [
                    styles.pasteChip,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Paste invite from clipboard"
                >
                  <Ionicons
                    name="clipboard-outline"
                    size={13}
                    color={BL05_COLORS.primary}
                  />
                  <Text style={styles.pasteChipText}>Paste</Text>
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() => lookupInvite(inputValue)}
              disabled={isLookingUp || isJoining || !inputValue.trim()}
              style={({ pressed }) => [
                styles.lookupButton,
                (isLookingUp || isJoining || !inputValue.trim()) &&
                  styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Find group by invite code"
            >
              {isLookingUp ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="search-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.lookupButtonText}>Check Invite</Text>
                </>
              )}
            </Pressable>
          </View>

          {/* Loading State for Deep Link Auto-Check */}
          {isLookingUp && !preview ? (
            <View style={styles.stateCard}>
              <ActivityIndicator size="large" color={BL05_COLORS.primary} />
              <Text style={styles.stateTitle}>Checking invite link...</Text>
              <Text style={styles.stateSubtitle}>
                Verifying code and loading group details.
              </Text>
            </View>
          ) : null}

          {/* Error State (AC #3) */}
          {errorState ? (
            <View style={styles.errorCard}>
              <View style={styles.errorIconCircle}>
                <Ionicons
                  name={
                    errorState.isExpired
                      ? 'time-outline'
                      : 'alert-circle-outline'
                  }
                  size={24}
                  color={BL05_COLORS.danger}
                />
              </View>
              <Text style={styles.errorTitle}>{errorState.title}</Text>
              <Text style={styles.errorMessage}>{errorState.message}</Text>
            </View>
          ) : null}

          {/* Valid Group Preview Card (AC #2, #4, #5) */}
          {preview ? (
            <View style={styles.previewCard}>
              <View style={styles.previewBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={BL05_COLORS.success}
                />
                <Text style={styles.previewBadgeText}>Valid Invitation</Text>
              </View>

              <View style={styles.previewHeader}>
                <View style={styles.groupAvatar}>
                  <Text style={styles.groupAvatarText}>
                    {getGroupInitial(preview.group.name)}
                  </Text>
                </View>

                <View style={styles.previewMeta}>
                  <Text style={styles.groupName} numberOfLines={2}>
                    {preview.group.name}
                  </Text>
                  <Text style={styles.groupSubmeta}>
                    Code: {preview.invitation.join_code}
                  </Text>
                </View>
              </View>

              {preview.group.description ? (
                <Text style={styles.groupDescription}>
                  {preview.group.description}
                </Text>
              ) : null}

              <View style={styles.metaPillRow}>
                <View style={styles.metaPill}>
                  <Ionicons
                    name="calendar-outline"
                    size={13}
                    color={BL05_COLORS.primary}
                  />
                  <Text style={styles.metaPillText}>
                    {formatExpiryDate(preview.invitation.expires_at)}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              {isAuthLoading ? (
                <View style={styles.authCheckRow}>
                  <ActivityIndicator size="small" color={BL05_COLORS.primary} />
                  <Text style={styles.authCheckText}>Checking session...</Text>
                </View>
              ) : isAuthenticated ? (
                <Pressable
                  onPress={handleJoinGroup}
                  disabled={isJoining}
                  style={({ pressed }) => [
                    styles.primaryActionButton,
                    isJoining && styles.buttonDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Join ${preview.group.name}`}
                >
                  {isJoining ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons
                        name="people-outline"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.primaryActionText}>Join Group</Text>
                    </>
                  )}
                </Pressable>
              ) : (
                <View style={styles.authGateBlock}>
                  <View style={styles.authNoticeBox}>
                    <Ionicons
                      name="lock-closed-outline"
                      size={16}
                      color={BL05_COLORS.primary}
                    />
                    <Text style={styles.authNoticeText}>
                      Sign in or create an account first. You will automatically
                      join{' '}
                      <Text style={styles.authNoticeBold}>
                        {preview.group.name}
                      </Text>{' '}
                      right after signing in.
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => handleAuthRedirect('/(auth)/login')}
                    style={({ pressed }) => [
                      styles.primaryActionButton,
                      pressed && styles.buttonPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Sign in to join group"
                  >
                    <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryActionText}>
                      Sign In to Join
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleAuthRedirect('/(auth)/register')}
                    style={({ pressed }) => [
                      styles.secondaryActionButton,
                      pressed && styles.buttonPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Create account to join group"
                  >
                    <Text style={styles.secondaryActionText}>
                      Create Account to Join
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}

          {/* Helpful Hint When Idle */}
          {!preview && !errorState && !isLookingUp ? (
            <View style={styles.hintCard}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={BL05_COLORS.primary}
              />
              <Text style={styles.hintText}>
                Ask a group member to open Group Settings → Add member to copy
                the invite link or scan their QR code.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BL05_COLORS.background,
  },
  header: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingBottom: 42,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FontFamilies.display,
    fontSize: 22,
    color: '#FFFFFF',
  },
  headerSpacer: {
    width: 38,
    height: 38,
  },
  headerSubtitle: {
    marginTop: 12,
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255, 255, 255, 0.88)',
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  panelWrapper: {
    flex: 1,
    marginTop: -22,
    backgroundColor: BL05_COLORS.background,
    borderTopLeftRadius: Radius.panel,
    borderTopRightRadius: Radius.panel,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 22,
    gap: 16,
  },
  card: {
    backgroundColor: BL05_COLORS.surface,
    borderRadius: Radius.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: BL05_COLORS.divider,
    gap: 12,
  },
  fieldLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: BL05_COLORS.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: BL05_COLORS.border,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
  },
  textInput: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: BL05_COLORS.textPrimary,
    paddingVertical: 10,
  },
  pasteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: BL05_COLORS.primarySoft,
  },
  pasteChipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: BL05_COLORS.primary,
  },
  lookupButton: {
    height: 46,
    borderRadius: Radius.pill,
    backgroundColor: BL05_COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  lookupButtonText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  stateCard: {
    backgroundColor: BL05_COLORS.surface,
    borderRadius: Radius.xl,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: BL05_COLORS.divider,
  },
  stateTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: BL05_COLORS.textPrimary,
    marginTop: 4,
  },
  stateSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: BL05_COLORS.textSecondary,
    textAlign: 'center',
  },
  errorCard: {
    backgroundColor: BL05_COLORS.surface,
    borderRadius: Radius.xl,
    padding: 20,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#F5C2C0',
  },
  errorIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: BL05_COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  errorTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: BL05_COLORS.danger,
    textAlign: 'center',
  },
  errorMessage: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: BL05_COLORS.textSecondary,
    textAlign: 'center',
  },
  previewCard: {
    backgroundColor: BL05_COLORS.surface,
    borderRadius: Radius.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: BL05_COLORS.border,
    gap: 14,
  },
  previewBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: BL05_COLORS.successSoft,
  },
  previewBadgeText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: BL05_COLORS.success,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  groupAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: BL05_COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupAvatarText: {
    fontFamily: FontFamilies.bold,
    fontSize: 20,
    color: '#FFFFFF',
  },
  previewMeta: {
    flex: 1,
    gap: 2,
  },
  groupName: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    lineHeight: 23,
    color: BL05_COLORS.textPrimary,
  },
  groupSubmeta: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: BL05_COLORS.textSecondary,
  },
  groupDescription: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BL05_COLORS.textSecondary,
  },
  metaPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: BL05_COLORS.primarySoft,
  },
  metaPillText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: BL05_COLORS.primary,
  },
  divider: {
    height: 1,
    backgroundColor: BL05_COLORS.divider,
  },
  authCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  authCheckText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: BL05_COLORS.textSecondary,
  },
  authGateBlock: {
    gap: 10,
  },
  authNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: BL05_COLORS.primarySoft,
    borderRadius: Radius.md,
    padding: 12,
  },
  authNoticeText: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: BL05_COLORS.textPrimary,
  },
  authNoticeBold: {
    fontFamily: FontFamilies.semiBold,
    color: BL05_COLORS.primaryDark,
  },
  primaryActionButton: {
    height: 48,
    borderRadius: Radius.pill,
    backgroundColor: BL05_COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryActionText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  secondaryActionButton: {
    height: 46,
    borderRadius: Radius.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: BL05_COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: BL05_COLORS.primary,
  },
  hintCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: BL05_COLORS.primarySoft,
    borderRadius: Radius.lg,
    padding: 14,
  },
  hintText: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: BL05_COLORS.textSecondary,
  },
  buttonPressed: {
    opacity: 0.78,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});
