import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '@/components/ui/AppButton';
import DatePickerModal, {
  formatDisplayDate,
  getTodayIsoDate,
} from '@/components/ui/DatePickerModal';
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
  createGroup,
  getGroupBackgrounds,
  type GroupBackground,
} from '@/services/group.service';
import { saveGroupJoinCode } from '@/services/invite.service';

import { resolveAvatarUrl } from '@/services/user.service';


const MIN_GROUP_NAME_LENGTH = 2;
const MAX_GROUP_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

type DummyFriend = {
  id: string;
  name: string;
  avatar: string;
};

// Temporary UI-only dummy friends matching the Figma prototype until a Friends/Users endpoint is available.
const INITIAL_DUMMY_FRIENDS: DummyFriend[] = [
  {
    id: 'dummy-1',
    name: 'Jibral',
    avatar: 'https://i.pravatar.cc/150?img=12',
  },
  {
    id: 'dummy-2',
    name: 'Kevin',
    avatar: 'https://i.pravatar.cc/150?img=13',
  },
  {
    id: 'dummy-3',
    name: 'Kenshin',
    avatar: 'https://i.pravatar.cc/150?img=14',
  },
  {
    id: 'dummy-4',
    name: 'Syalo',
    avatar: 'https://i.pravatar.cc/150?img=15',
  },
];

type FormErrors = {
  name?: string;
  description?: string;
  dateRange?: string;
};

type ActiveDateField = 'start' | 'end' | null;

export default function CreateGroupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  // Form fields
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [selectedBackgroundId, setSelectedBackgroundId] = useState<string | null>(
    null,
  );
  const [selectedFriends, setSelectedFriends] = useState<string[]>(
    INITIAL_DUMMY_FRIENDS.map((friend) => friend.id),
  );

  // Date picker modal state
  const [activeDateField, setActiveDateField] = useState<ActiveDateField>(null);

  // Background catalog state (GET /api/groups/backgrounds)
  const [backgrounds, setBackgrounds] = useState<GroupBackground[]>([]);
  const [isLoadingBackgrounds, setIsLoadingBackgrounds] = useState(true);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);

  // Submission & validation state
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadBackgrounds = useCallback(async () => {
    setIsLoadingBackgrounds(true);
    setBackgroundError(null);

    try {
      const response = await getGroupBackgrounds();
      const items = response.data?.backgrounds ?? [];
      setBackgrounds(items);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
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

      const message =
        error instanceof ApiError
          ? error.message
          : 'Could not load background options.';
      setBackgroundError(message);
    } finally {
      setIsLoadingBackgrounds(false);
    }
  }, [router]);

  useEffect(() => {
    loadBackgrounds();
  }, [loadBackgrounds]);

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};
    const trimmedName = groupName.trim();
    const trimmedDescription = description.trim();

    if (!trimmedName) {
      nextErrors.name = 'Group name is required.';
    } else if (trimmedName.length < MIN_GROUP_NAME_LENGTH) {
      nextErrors.name = `Group name must be at least ${MIN_GROUP_NAME_LENGTH} characters.`;
    } else if (trimmedName.length > MAX_GROUP_NAME_LENGTH) {
      nextErrors.name = `Group name must be ${MAX_GROUP_NAME_LENGTH} characters or fewer.`;
    }

    if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
      nextErrors.description = `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
    }

    if (endDate) {
      const effectiveStartDate = startDate ?? getTodayIsoDate();
      if (endDate < effectiveStartDate) {
        nextErrors.dateRange = 'End date cannot be earlier than start date.';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSelectDate = (isoDate: string) => {
    if (activeDateField === 'start') {
      setStartDate(isoDate);
      // Clear endDate if it becomes earlier than the new startDate
      if (endDate && endDate < isoDate) {
        setEndDate(null);
      }
      setErrors((prev) => ({ ...prev, dateRange: undefined }));
    } else if (activeDateField === 'end') {
      setEndDate(isoDate);
      setErrors((prev) => ({ ...prev, dateRange: undefined }));
    }
  };

  const handleClearDate = () => {
    if (activeDateField === 'start') {
      setStartDate(null);
      setErrors((prev) => ({ ...prev, dateRange: undefined }));
    } else if (activeDateField === 'end') {
      setEndDate(null);
      setErrors((prev) => ({ ...prev, dateRange: undefined }));
    }
  };

  const applyServerValidationDetails = (details: unknown) => {
    if (!details || typeof details !== 'object') return;
    const fieldErrors = details as Record<string, string[] | undefined>;
    const nextErrors: FormErrors = {};

    if (fieldErrors.name?.[0]) nextErrors.name = fieldErrors.name[0];
    if (fieldErrors.description?.[0]) {
      nextErrors.description = fieldErrors.description[0];
    }
    if (fieldErrors.start_date?.[0] || fieldErrors.end_date?.[0]) {
      nextErrors.dateRange =
        fieldErrors.end_date?.[0] ?? fieldErrors.start_date?.[0];
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...nextErrors }));
    }
  };

  const handleCreateGroup = async () => {
    if (isSubmitting || !validateForm()) return;

    setIsSubmitting(true);

    try {
      const trimmedDescription = description.trim();

      const response = await createGroup({
        name: groupName.trim(),
        ...(trimmedDescription ? { description: trimmedDescription } : {}),
        ...(startDate ? { start_date: startDate } : {}),
        ...(endDate ? { end_date: endDate } : {}),
        background_id: selectedBackgroundId,
        // Keep member_ids empty for now since dummy friends are UI-only placeholders (not database UUIDs).
        member_ids: [],
      });

      const createdGroup = response.data.group;

      if (createdGroup.join_code) {
        await saveGroupJoinCode(createdGroup.id, createdGroup.join_code);
      }

      const inviteInfo = createdGroup.join_code
        ? `\nInvite code: ${createdGroup.join_code}`
        : '';

      Alert.alert(
        'Group Created',
        `"${createdGroup.name}" is ready!${inviteInfo}`,
        [
          {
            text: 'Done',
            onPress: () => router.back(),
          },
        ],
      );
    } catch (error) {
      if (error instanceof ApiError) {
        switch (error.code) {
          case 'UNAUTHORIZED':
            Alert.alert(
              'Session Expired',
              'Please sign in again to create a group.',
              [
                {
                  text: 'OK',
                  onPress: () => router.replace('/(auth)/login'),
                },
              ],
            );
            break;

          case 'VALIDATION_ERROR':
            applyServerValidationDetails(error.details);
            Alert.alert('Invalid Input', error.message);
            break;

          case 'INVALID_DATE_RANGE':
            setErrors((prev) => ({
              ...prev,
              dateRange: error.message,
            }));
            Alert.alert('Invalid Date Range', error.message);
            break;

          case 'BACKGROUND_NOT_FOUND':
            setSelectedBackgroundId(null);
            loadBackgrounds();
            Alert.alert(
              'Background Unavailable',
              'The selected background is no longer available. Please choose another option or use Default.',
            );
            break;

          case 'INVALID_MEMBER_SELECTION':
          case 'MEMBER_NOT_FOUND':
          case 'USER_PROFILE_NOT_FOUND':
          case 'GROUP_CREATE_FAILED':
          case 'REQUEST_TIMEOUT':
            Alert.alert('Unable to Create Group', error.message);
            break;

          default:
            Alert.alert('Unable to Create Group', error.message);
            break;
        }
      } else {
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please check your connection and try again.',
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleFriend = (friendId: string) => {
    setSelectedFriends((prev) =>
      prev.includes(friendId)
        ? prev.filter((id) => id !== friendId)
        : [...prev, friendId],
    );
  };

  const handleAddMoreFriends = () => {
    Alert.alert(
      'Add More Friends',
      'Adding friends from your account will be available once the Friends feature is connected.',
    );
  };

  const todayIso = getTodayIsoDate();
  const ownerAvatarUrl = resolveAvatarUrl(user?.avatar_url, user?.updated_at);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* HEADER */}
      <GradientHeader
        title="Create Group"
        onBack={() => router.back()}
        titleFontSize={18}
      />

      {/* MAIN CONTENT PANEL */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* INTRODUCTION */}
        <View style={styles.introSection}>
          <Text style={styles.heading}>A place for shared plans</Text>
          <Text style={styles.subtitle}>
            Set up your group details and split bills together effortlessly.
          </Text>
        </View>

        {/* GROUP NAME */}
        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>
              Group name <Text style={styles.requiredMark}>*</Text>
            </Text>
            <Text style={styles.counterLabel}>
              {groupName.trim().length}/{MAX_GROUP_NAME_LENGTH}
            </Text>
          </View>

          <TextInput
            value={groupName}
            onChangeText={(value) => {
              setGroupName(value);
              if (errors.name) {
                setErrors((prev) => ({ ...prev, name: undefined }));
              }
            }}
            placeholder="e.g. CHIPPERS, Bali Trip"
            placeholderTextColor={ThemeColors.textPlaceholder}
            style={[
              styles.textInput,
              errors.name && styles.inputError,
            ]}
            maxLength={MAX_GROUP_NAME_LENGTH}
            autoCapitalize="words"
            returnKeyType="next"
            editable={!isSubmitting}
          />

          {errors.name ? (
            <Text style={styles.errorText}>{errors.name}</Text>
          ) : null}
        </View>

        {/* DESCRIPTION */}
        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>Description</Text>
            <Text style={styles.optionalLabel}>
              Optional · {description.trim().length}/{MAX_DESCRIPTION_LENGTH}
            </Text>
          </View>

          <TextInput
            value={description}
            onChangeText={(value) => {
              setDescription(value);
              if (errors.description) {
                setErrors((prev) => ({ ...prev, description: undefined }));
              }
            }}
            placeholder="Add a short note about this group or trip..."
            placeholderTextColor={ThemeColors.textPlaceholder}
            style={[
              styles.textInput,
              styles.textAreaInput,
              errors.description && styles.inputError,
            ]}
            maxLength={MAX_DESCRIPTION_LENGTH}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            editable={!isSubmitting}
          />

          {errors.description ? (
            <Text style={styles.errorText}>{errors.description}</Text>
          ) : null}
        </View>

        {/* GROUP PERIOD (START DATE & END DATE) */}
        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>Activity period</Text>
            <Text style={styles.optionalLabel}>Optional</Text>
          </View>

          <View style={styles.dateRow}>
            {/* Start Date */}
            <View style={styles.dateFieldWrapper}>
              <Text style={styles.dateSubLabel}>Start date</Text>
              <View
                style={[
                  styles.dateTrigger,
                  errors.dateRange && styles.inputError,
                ]}
              >
                <Pressable
                  style={({ pressed }) => [
                    styles.dateTriggerMain,
                    pressed && styles.dateTriggerPressed,
                  ]}
                  onPress={() => setActiveDateField('start')}
                  disabled={isSubmitting}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={17}
                    color={
                      startDate ? ThemeColors.primary : ThemeColors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.dateText,
                      !startDate && styles.datePlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {startDate
                      ? formatDisplayDate(startDate)
                      : 'Today (default)'}
                  </Text>
                </Pressable>
                {startDate ? (
                  <Pressable
                    onPress={() => {
                      setStartDate(null);
                      setErrors((prev) => ({ ...prev, dateRange: undefined }));
                    }}
                    disabled={isSubmitting}
                    style={styles.dateClearButton}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Clear start date"
                  >
                    <Ionicons
                      name="close-circle"
                      size={16}
                      color={ThemeColors.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* End Date */}
            <View style={styles.dateFieldWrapper}>
              <Text style={styles.dateSubLabel}>End date</Text>
              <View
                style={[
                  styles.dateTrigger,
                  errors.dateRange && styles.inputError,
                ]}
              >
                <Pressable
                  style={({ pressed }) => [
                    styles.dateTriggerMain,
                    pressed && styles.dateTriggerPressed,
                  ]}
                  onPress={() => setActiveDateField('end')}
                  disabled={isSubmitting}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={17}
                    color={
                      endDate ? ThemeColors.primary : ThemeColors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.dateText,
                      !endDate && styles.datePlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {endDate ? formatDisplayDate(endDate) : 'No end date'}
                  </Text>
                </Pressable>
                {endDate ? (
                  <Pressable
                    onPress={() => {
                      setEndDate(null);
                      setErrors((prev) => ({ ...prev, dateRange: undefined }));
                    }}
                    disabled={isSubmitting}
                    style={styles.dateClearButton}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Clear end date"
                  >
                    <Ionicons
                      name="close-circle"
                      size={16}
                      color={ThemeColors.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          {errors.dateRange ? (
            <Text style={styles.errorText}>{errors.dateRange}</Text>
          ) : (
            <Text style={styles.helperText}>
              Leave empty to start today without an end date.
            </Text>
          )}
        </View>

        {/* GROUP BACKGROUND CATALOG (BL-06 GET /api/groups/backgrounds) */}
        <View style={styles.section}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>Group background</Text>
            <Text style={styles.optionalLabel}>Optional</Text>
          </View>

          {isLoadingBackgrounds ? (
            <View style={styles.backgroundStateBox}>
              <ActivityIndicator size="small" color={ThemeColors.primary} />
              <Text style={styles.backgroundStateText}>
                Loading background themes...
              </Text>
            </View>
          ) : backgroundError ? (
            <View style={styles.backgroundErrorBox}>
              <View style={styles.backgroundErrorContent}>
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={ThemeColors.danger}
                />
                <Text style={styles.backgroundErrorText}>
                  {backgroundError}
                </Text>
              </View>
              <Pressable
                onPress={loadBackgrounds}
                style={styles.retryChip}
                hitSlop={6}
              >
                <Text style={styles.retryChipText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.backgroundList}
              >
                {/* Default / No background option */}
                <Pressable
                  onPress={() => setSelectedBackgroundId(null)}
                  disabled={isSubmitting}
                  style={({ pressed }) => [
                    styles.backgroundCard,
                    selectedBackgroundId === null &&
                      styles.backgroundCardSelected,
                    pressed && styles.backgroundCardPressed,
                  ]}
                >
                  <View style={styles.defaultBackgroundThumb}>
                    <Ionicons
                      name="color-palette-outline"
                      size={24}
                      color={ThemeColors.primary}
                    />
                  </View>

                  <View style={styles.backgroundCardFooter}>
                    <Text
                      style={styles.backgroundCardName}
                      numberOfLines={1}
                    >
                      Default
                    </Text>
                  </View>

                  {selectedBackgroundId === null && (
                    <View style={styles.selectedBadge}>
                      <Ionicons
                        name="checkmark"
                        size={13}
                        color={ThemeColors.textOnPrimary}
                      />
                    </View>
                  )}
                </Pressable>

                {/* Preset catalog backgrounds from backend */}
                {backgrounds.map((bg) => {
                  const isSelected = selectedBackgroundId === bg.id;
                  return (
                    <Pressable
                      key={bg.id}
                      onPress={() => setSelectedBackgroundId(bg.id)}
                      disabled={isSubmitting}
                      style={({ pressed }) => [
                        styles.backgroundCard,
                        isSelected && styles.backgroundCardSelected,
                        pressed && styles.backgroundCardPressed,
                      ]}
                    >
                      <Image
                        source={{ uri: bg.image_url }}
                        style={styles.backgroundThumb}
                        resizeMode="cover"
                      />

                      <View style={styles.backgroundCardFooter}>
                        <Text
                          style={styles.backgroundCardName}
                          numberOfLines={1}
                        >
                          {bg.name}
                        </Text>
                      </View>

                      {isSelected && (
                        <View style={styles.selectedBadge}>
                          <Ionicons
                            name="checkmark"
                            size={13}
                            color={ThemeColors.textOnPrimary}
                          />
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>

              {backgrounds.length === 0 ? (
                <Text style={styles.helperText}>
                  No preset backgrounds available yet. Your group will use the
                  default style.
                </Text>
              ) : null}
            </>
          )}
        </View>

        {/* MEMBERS SECTION */}
        <View style={styles.membersSection}>
          <View style={styles.membersHeader}>
            <Text style={styles.sectionTitle}>Members</Text>
            <Text style={styles.selectedCount}>
              You + {selectedFriends.length} selected
            </Text>
          </View>

          {/* Current user (Group admin) */}
          <View style={styles.memberRow}>
            <View style={styles.memberInfo}>
              {ownerAvatarUrl ? (
                <Image
                  source={{ uri: ownerAvatarUrl }}
                  style={styles.memberAvatar}
                />
              ) : (
                <View style={styles.currentUserAvatar}>
                  <Ionicons
                    name="person"
                    size={20}
                    color={ThemeColors.textOnPrimary}
                  />
                </View>
              )}

              <View style={styles.memberTextGroup}>
                <Text style={styles.memberName} numberOfLines={1}>
                  You
                </Text>
                <Text style={styles.memberRole}>Group admin</Text>
              </View>
            </View>

            <View style={[styles.checkbox, styles.checkboxSelected]}>
              <Ionicons
                name="checkmark"
                size={14}
                color={ThemeColors.textOnPrimary}
              />
            </View>
          </View>

          {/* Dummy friends list (UI preview — does not send non-UUID IDs to backend) */}
          {INITIAL_DUMMY_FRIENDS.map((friend) => {
            const isSelected = selectedFriends.includes(friend.id);

            return (
              <Pressable
                key={friend.id}
                style={({ pressed }) => [
                  styles.memberRow,
                  pressed && styles.memberRowPressed,
                ]}
                onPress={() => toggleFriend(friend.id)}
                disabled={isSubmitting}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
              >
                <View style={styles.memberInfo}>
                  <Image
                    source={{ uri: friend.avatar }}
                    style={styles.memberAvatar}
                  />

                  <View style={styles.memberTextGroup}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {friend.name}
                    </Text>
                    <Text style={styles.memberRole}>Friend</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.checkbox,
                    isSelected && styles.checkboxSelected,
                  ]}
                >
                  {isSelected && (
                    <Ionicons
                      name="checkmark"
                      size={14}
                      color={ThemeColors.textOnPrimary}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}

          {/* + Add more friends */}
          <Pressable
            style={({ pressed }) => [
              styles.addFriendsButton,
              pressed && styles.addFriendsButtonPressed,
            ]}
            onPress={handleAddMoreFriends}
            disabled={isSubmitting}
            hitSlop={6}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={18} color={ThemeColors.primary} />
            <Text style={styles.addFriendsText}>Add more friends</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* BOTTOM ACTION BAR */}
      <View
        style={[
          styles.bottomContainer,
          { paddingBottom: Math.max(insets.bottom, 16) },
        ]}
      >
        <AppButton
          title={isSubmitting ? 'Creating Group...' : 'Create Group'}
          variant="primary"
          size="large"
          loading={isSubmitting}
          disabled={isSubmitting}
          onPress={handleCreateGroup}
        />
      </View>

      {/* CALENDAR DATE PICKER MODAL */}
      <DatePickerModal
        visible={activeDateField !== null}
        title={
          activeDateField === 'start' ? 'Select Start Date' : 'Select End Date'
        }
        value={activeDateField === 'start' ? startDate : endDate}
        minDate={
          activeDateField === 'end' ? (startDate ?? todayIso) : undefined
        }
        onSelect={handleSelectDate}
        onClear={handleClearDate}
        onClose={() => setActiveDateField(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ThemeColors.gradientEnd,
  },

  // Content panel
  scrollView: {
    flex: 1,
    marginTop: -24,
    backgroundColor: ThemeColors.background,
    borderTopLeftRadius: Radius.panel,
    borderTopRightRadius: Radius.panel,
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 22,
    paddingBottom: 28,
  },

  // Intro
  introSection: {
    marginBottom: 22,
  },
  heading: {
    fontFamily: FontFamilies.bold,
    fontSize: 19,
    lineHeight: 26,
    color: ThemeColors.textPrimary,
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    color: ThemeColors.textSecondary,
    marginTop: 4,
  },

  // Shared Form Sections
  section: {
    marginBottom: 22,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  fieldLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: ThemeColors.textSecondary,
  },
  requiredMark: {
    color: ThemeColors.danger,
  },
  counterLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
  },
  optionalLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
  },
  textInput: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    backgroundColor: ThemeColors.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
    color: ThemeColors.textPrimary,
  },
  textAreaInput: {
    minHeight: 88,
    paddingTop: 12,
  },
  inputError: {
    borderColor: ThemeColors.danger,
  },
  errorText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.danger,
    marginTop: 6,
  },
  helperText: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    lineHeight: 16,
    color: ThemeColors.textMuted,
    marginTop: 6,
  },

  // Date Pickers
  dateRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateFieldWrapper: {
    flex: 1,
  },
  dateSubLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.textMuted,
    marginBottom: 6,
  },
  dateTrigger: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    backgroundColor: ThemeColors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  dateTriggerMain: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dateClearButton: {
    paddingRight: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTriggerPressed: {
    backgroundColor: ThemeColors.surfaceMuted,
  },
  dateText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textPrimary,
  },
  datePlaceholder: {
    fontFamily: FontFamilies.regular,
    color: ThemeColors.textPlaceholder,
  },

  // Backgrounds Catalog
  backgroundStateBox: {
    minHeight: 92,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    backgroundColor: ThemeColors.surfaceMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  backgroundStateText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textSecondary,
  },
  backgroundErrorBox: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#F3C7C4',
    backgroundColor: ThemeColors.dangerSoft,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backgroundErrorContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backgroundErrorText: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  retryChip: {
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#F3C7C4',
  },
  retryChipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  backgroundList: {
    gap: 12,
    paddingVertical: 2,
  },
  backgroundCard: {
    width: 118,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: ThemeColors.border,
    backgroundColor: ThemeColors.surface,
    overflow: 'hidden',
    position: 'relative',
  },
  backgroundCardSelected: {
    borderColor: ThemeColors.primary,
    borderWidth: 2,
  },
  backgroundCardPressed: {
    opacity: 0.85,
  },
  defaultBackgroundThumb: {
    width: '100%',
    height: 72,
    backgroundColor: ThemeColors.surfaceCardBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backgroundThumb: {
    width: '100%',
    height: 72,
    backgroundColor: ThemeColors.surfacePlaceholder,
  },
  backgroundCardFooter: {
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  backgroundCardName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: ThemeColors.textPrimary,
    textAlign: 'center',
  },
  selectedBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: ThemeColors.surface,
  },

  // Members
  membersSection: {
    marginBottom: 8,
  },
  membersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    lineHeight: 20,
    color: ThemeColors.textPrimary,
  },
  selectedCount: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    lineHeight: 16,
    color: ThemeColors.accentTeal,
  },
  memberRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  memberRowPressed: {
    opacity: 0.75,
  },
  memberInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 10,
  },
  memberTextGroup: {
    flex: 1,
  },
  currentUserAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ThemeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ThemeColors.surfacePlaceholder,
  },
  memberName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: ThemeColors.textPrimary,
  },
  memberRole: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
    color: ThemeColors.textSecondary,
    marginTop: 2,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#B7C5D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: ThemeColors.primary,
    borderColor: ThemeColors.primary,
  },
  addFriendsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 14,
  },
  addFriendsButtonPressed: {
    opacity: 0.7,
  },
  addFriendsText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: ThemeColors.primary,
  },

  // Bottom Button
  bottomContainer: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 12,
    backgroundColor: ThemeColors.background,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
  },
});
