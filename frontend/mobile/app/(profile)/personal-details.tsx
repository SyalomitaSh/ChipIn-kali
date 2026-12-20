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
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '@/components/ui/AppButton';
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
import {
  getMyProfile,
  resolveAvatarUrl,
  updateMyProfile,
  type AvatarFilePayload,
} from '@/services/user.service';

const MIN_FULL_NAME_LENGTH = 2;
const MAX_FULL_NAME_LENGTH = 50;
const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function resolvePickedImage(
  asset: ImagePicker.ImagePickerAsset,
): { file: AvatarFilePayload } | { error: string } {
  let mimeType = asset.mimeType?.toLowerCase();
  if (mimeType === 'image/jpg') {
    mimeType = 'image/jpeg';
  }

  if (!mimeType) {
    const sourceName = (asset.fileName ?? asset.uri).toLowerCase();
    if (sourceName.endsWith('.png')) {
      mimeType = 'image/png';
    } else if (sourceName.endsWith('.webp')) {
      mimeType = 'image/webp';
    } else if (sourceName.endsWith('.jpg') || sourceName.endsWith('.jpeg')) {
      mimeType = 'image/jpeg';
    }
  }

  if (!mimeType || !ALLOWED_MIME_TYPES.includes(mimeType)) {
    return { error: 'Please select a JPG, PNG, or WebP image.' };
  }

  if (
    asset.fileSize !== undefined &&
    asset.fileSize > MAX_AVATAR_SIZE_BYTES
  ) {
    return { error: 'Photo size must be 5 MB or smaller.' };
  }

  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const fileName = `avatar.${ext}`;

  return {
    file: {
      uri: asset.uri,
      name: fileName,
      type: mimeType,
    },
  };
}

export default function PersonalDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();

  const [isLoadingProfile, setIsLoadingProfile] = useState(!user);
  const [isEditing, setIsEditing] = useState(false);
  const [fullNameInput, setFullNameInput] = useState(user?.full_name ?? '');
  const [selectedAvatar, setSelectedAvatar] =
    useState<AvatarFilePayload | null>(null);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  // Keep form synced with latest user when not editing
  useEffect(() => {
    if (!isEditing && user) {
      setFullNameInput(user.full_name ?? '');
    }
  }, [isEditing, user]);

  const fetchLatestProfile = useCallback(async () => {
    try {
      const response = await getMyProfile();
      if (response.data?.user) {
        updateUser(response.data.user);
      }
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
      }
    } finally {
      setIsLoadingProfile(false);
    }
  }, [router, updateUser]);

  useFocusEffect(
    useCallback(() => {
      fetchLatestProfile();
    }, [fetchLatestProfile]),
  );

  const handleEnterEditMode = () => {
    setFullNameInput(user?.full_name ?? '');
    setSelectedAvatar(null);
    setNameError(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setFullNameInput(user?.full_name ?? '');
    setSelectedAvatar(null);
    setNameError(null);
    setIsEditing(false);
  };

  const handlePickAvatar = async () => {
    if (isPickingImage || isSaving) return;

    try {
      setIsPickingImage(true);

      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission Required',
          'Please allow gallery access to update your profile photo.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        allowsMultipleSelection: false,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const parsed = resolvePickedImage(result.assets[0]);
      if ('error' in parsed) {
        Alert.alert('Invalid Photo', parsed.error);
        return;
      }

      setSelectedAvatar(parsed.file);
    } catch {
      Alert.alert(
        'Unable to Pick Photo',
        'Something went wrong while opening your gallery. Please try again.',
      );
    } finally {
      setIsPickingImage(false);
    }
  };

  const trimmedFullName = fullNameInput.trim();
  const originalFullName = (user?.full_name ?? '').trim();
  const isNameChanged = trimmedFullName !== originalFullName;
  const hasChanges = isNameChanged || Boolean(selectedAvatar);

  const validateBeforeSave = (): boolean => {
    if (isNameChanged) {
      if (!trimmedFullName) {
        setNameError('Full name is required.');
        return false;
      }
      if (trimmedFullName.length < MIN_FULL_NAME_LENGTH) {
        setNameError(
          `Full name must be at least ${MIN_FULL_NAME_LENGTH} characters.`,
        );
        return false;
      }
      if (trimmedFullName.length > MAX_FULL_NAME_LENGTH) {
        setNameError(
          `Full name must be ${MAX_FULL_NAME_LENGTH} characters or fewer.`,
        );
        return false;
      }
    }

    setNameError(null);
    return true;
  };

  const handleSaveProfile = async () => {
    if (isSaving || !hasChanges || !validateBeforeSave()) return;

    setIsSaving(true);

    try {
      const response = await updateMyProfile({
        ...(isNameChanged ? { full_name: trimmedFullName } : {}),
        ...(selectedAvatar ? { avatar: selectedAvatar } : {}),
      });

      if (response.data?.user) {
        updateUser(response.data.user);
        setFullNameInput(response.data.user.full_name);
      }

      setSelectedAvatar(null);
      setNameError(null);
      setIsEditing(false);

      Alert.alert(
        'Profile Updated',
        'Your profile changes have been saved.',
      );
    } catch (error) {
      if (error instanceof ApiError) {
        switch (error.code) {
          case 'UNAUTHORIZED':
            Alert.alert(
              'Session Expired',
              'Please sign in again to update your profile.',
              [
                {
                  text: 'OK',
                  onPress: () => router.replace('/(auth)/login'),
                },
              ],
            );
            break;

          case 'VALIDATION_ERROR': {
            const details = error.details as
              | Record<string, string[] | undefined>
              | undefined;
            if (details?.full_name?.[0]) {
              setNameError(details.full_name[0]);
            }
            Alert.alert('Invalid Input', error.message);
            break;
          }

          case 'EMPTY_UPDATE':
          case 'INVALID_FILE_TYPE':
          case 'FILE_TOO_LARGE':
          case 'INVALID_UPLOAD':
          case 'AVATAR_UPLOAD_FAILED':
          case 'PROFILE_NOT_FOUND':
          case 'REQUEST_TIMEOUT':
            Alert.alert('Update Failed', error.message);
            break;

          default:
            Alert.alert('Update Failed', error.message);
            break;
        }
      } else {
        if (__DEV__) {
          console.warn('[BL-03] Update profile network/unexpected error:', error);
        }
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please try again.',
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = user?.full_name || user?.username || 'User';
  const resolvedAvatar = resolveAvatarUrl(user?.avatar_url, user?.updated_at);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <GradientHeader
        title="Personal details"
        onBack={() => router.back()}
        titleFontSize={18}
      />

      <View style={styles.contentPanel}>
        {isLoadingProfile ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color={ThemeColors.primary} />
            <Text style={styles.loadingText}>Loading profile...</Text>
          </View>
        ) : (
          <>
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Heading */}
              <View style={styles.introSection}>
                <Text style={styles.heading}>Your account</Text>
                <Text style={styles.subtitle}>
                  Manage the name and photo other group members see.
                </Text>
              </View>

              {/* Account summary / Avatar editor card */}
              <View style={styles.accountCard}>
                <Pressable
                  onPress={isEditing ? handlePickAvatar : undefined}
                  disabled={!isEditing || isPickingImage || isSaving}
                  style={styles.avatarTrigger}
                  accessibilityRole={isEditing ? 'button' : undefined}
                  accessibilityLabel={
                    isEditing ? 'Change profile photo' : undefined
                  }
                >
                  {selectedAvatar ? (
                    <Image
                      source={{ uri: selectedAvatar.uri }}
                      style={styles.previewAvatarImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <MemberAvatar
                      uri={resolvedAvatar}
                      name={displayName}
                      seed={user?.id}
                      size={58}
                    />
                  )}

                  {isEditing ? (
                    <View style={styles.cameraBadge}>
                      <Ionicons
                        name="camera"
                        size={13}
                        color={ThemeColors.textOnPrimary}
                      />
                    </View>
                  ) : null}
                </Pressable>

                <View style={styles.accountInfo}>
                  <Text style={styles.accountName} numberOfLines={1}>
                    {isEditing ? trimmedFullName || displayName : displayName}
                  </Text>
                  {user?.username ? (
                    <Text style={styles.accountHandle} numberOfLines={1}>
                      @{user.username}
                    </Text>
                  ) : null}

                  {isEditing ? (
                    <View style={styles.photoActionsRow}>
                      <Pressable
                        onPress={handlePickAvatar}
                        disabled={isPickingImage || isSaving}
                        hitSlop={6}
                      >
                        <Text style={styles.changePhotoText}>
                          {isPickingImage
                            ? 'Opening gallery...'
                            : selectedAvatar
                              ? 'Choose another photo'
                              : 'Change photo'}
                        </Text>
                      </Pressable>

                      {selectedAvatar ? (
                        <Pressable
                          onPress={() => setSelectedAvatar(null)}
                          disabled={isSaving}
                          hitSlop={6}
                        >
                          <Text style={styles.undoPhotoText}>Undo</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>

              {isEditing ? (
                <Text style={styles.photoHint}>
                  JPG, PNG, or WebP · Max 5 MB
                </Text>
              ) : null}

              {/* PROFILE DETAILS */}
              <Text style={styles.sectionLabel}>PROFILE DETAILS</Text>

              {/* Full Name */}
              <View
                style={[
                  styles.detailCard,
                  isEditing && styles.detailCardEditable,
                  nameError && styles.detailCardError,
                ]}
              >
                <View style={styles.fieldHeaderRow}>
                  <Text style={styles.fieldLabel}>Full name</Text>
                  {isEditing ? (
                    <Text style={styles.counterText}>
                      {trimmedFullName.length}/{MAX_FULL_NAME_LENGTH}
                    </Text>
                  ) : null}
                </View>

                {isEditing ? (
                  <TextInput
                    value={fullNameInput}
                    onChangeText={(value) => {
                      setFullNameInput(value);
                      if (nameError) setNameError(null);
                    }}
                    placeholder="Enter your full name"
                    placeholderTextColor={ThemeColors.textPlaceholder}
                    style={styles.nameInput}
                    maxLength={MAX_FULL_NAME_LENGTH}
                    autoCapitalize="words"
                    returnKeyType="done"
                    editable={!isSaving}
                  />
                ) : (
                  <Text style={styles.fieldValue}>
                    {user?.full_name || '-'}
                  </Text>
                )}
              </View>

              {nameError ? (
                <Text style={styles.errorText}>{nameError}</Text>
              ) : null}

              {/* Username (read-only per Auth Contract PATCH /api/users/me) */}
              <View
                style={[
                  styles.detailCard,
                  isEditing && styles.detailCardReadOnly,
                ]}
              >
                <View style={styles.fieldHeaderRow}>
                  <Text style={styles.fieldLabel}>Username</Text>
                  {isEditing ? (
                    <Ionicons
                      name="lock-closed-outline"
                      size={13}
                      color={ThemeColors.textMuted}
                    />
                  ) : null}
                </View>
                <Text style={styles.fieldValue}>
                  {user?.username || '-'}
                </Text>
                {isEditing ? (
                  <Text style={styles.readOnlyHint}>
                    Username cannot be changed.
                  </Text>
                ) : null}
              </View>

              {/* Email (read-only per Auth Contract) */}
              <View
                style={[
                  styles.detailCard,
                  isEditing && styles.detailCardReadOnly,
                ]}
              >
                <View style={styles.fieldHeaderRow}>
                  <Text style={styles.fieldLabel}>Email</Text>
                  {isEditing ? (
                    <Ionicons
                      name="lock-closed-outline"
                      size={13}
                      color={ThemeColors.textMuted}
                    />
                  ) : null}
                </View>
                <Text style={styles.fieldValue}>{user?.email || '-'}</Text>
              </View>
            </ScrollView>

            {/* BOTTOM CTA BAR */}
            <View
              style={[
                styles.bottomContainer,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              {isEditing ? (
                <View style={styles.editButtonsGroup}>
                  <AppButton
                    title={isSaving ? 'Saving...' : 'Save changes'}
                    variant="primary"
                    size="large"
                    loading={isSaving}
                    disabled={isSaving || !hasChanges}
                    onPress={handleSaveProfile}
                  />
                  <AppButton
                    title="Cancel"
                    variant="outline"
                    size="medium"
                    disabled={isSaving}
                    onPress={handleCancelEdit}
                  />
                </View>
              ) : (
                <AppButton
                  title="Edit profile"
                  variant="primary"
                  size="large"
                  onPress={handleEnterEditMode}
                />
              )}
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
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
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    color: ThemeColors.textSecondary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 24,
    paddingBottom: 28,
    flexGrow: 1,
  },
  introSection: {
    marginBottom: 20,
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
  accountCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarTrigger: {
    position: 'relative',
  },
  previewAvatarImage: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: ThemeColors.surfacePlaceholder,
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: ThemeColors.primary,
    borderWidth: 2,
    borderColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountInfo: {
    flex: 1,
  },
  accountName: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
    lineHeight: 21,
    color: ThemeColors.textPrimary,
  },
  accountHandle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    marginTop: 2,
  },
  photoActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
  },
  changePhotoText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.primary,
  },
  undoPhotoText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  photoHint: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
    marginTop: 6,
    marginLeft: 4,
  },
  sectionLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: ThemeColors.textMuted,
    marginTop: 22,
    marginBottom: 10,
  },
  detailCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 12,
  },
  detailCardEditable: {
    borderColor: ThemeColors.primary,
  },
  detailCardReadOnly: {
    backgroundColor: ThemeColors.surfaceMuted,
  },
  detailCardError: {
    borderColor: ThemeColors.danger,
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  fieldLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.textPrimary,
  },
  counterText: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
  },
  fieldValue: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    color: ThemeColors.textSecondary,
  },
  nameInput: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
    color: ThemeColors.textPrimary,
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  readOnlyHint: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
    marginTop: 4,
  },
  errorText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.danger,
    marginTop: -6,
    marginBottom: 12,
    marginLeft: 4,
  },
  bottomContainer: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 12,
    backgroundColor: ThemeColors.background,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
  },
  editButtonsGroup: {
    gap: 10,
  },
});
