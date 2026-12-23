import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '@/components/ui/AppButton';
import GradientHeader from '@/components/ui/GradientHeader';
import {
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import { ApiError } from '@/services/api';
import { getMyGroups, type MyGroupSummary } from '@/services/group.service';
import {
  formatFileSize,
  uploadGroupReceipt,
  validateReceiptImage,
  type ReceiptImageFile,
} from '@/services/receipt.service';

function getFirstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function ScanReceiptScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    groupName?: string | string[];
    transactionId?: string | string[];
    transactionTitle?: string | string[];
  }>();

  const initialGroupId = getFirstParam(params.groupId);
  const initialGroupName = getFirstParam(params.groupName);
  const linkedTransactionTitle = getFirstParam(params.transactionTitle).trim();

  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  // Camera state
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isPickingGallery, setIsPickingGallery] = useState(false);

  // Captured / selected receipt state
  const [receipt, setReceipt] = useState<ReceiptImageFile | null>(null);

  // Target group selector state
  const [groups, setGroups] = useState<MyGroupSummary[]>([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(initialGroupId);

  // Upload state
  const [isUploading, setIsUploading] = useState(false);

  const loadUserGroups = useCallback(async () => {
    setIsLoadingGroups(true);
    setGroupsError(null);

    try {
      const response = await getMyGroups();
      const list = response.data?.groups ?? [];
      setGroups(list);

      if (!selectedGroupId && list.length === 1) {
        setSelectedGroupId(list[0].id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/(auth)/login');
        return;
      }
      setGroupsError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load your groups.',
      );
    } finally {
      setIsLoadingGroups(false);
    }
  }, [router, selectedGroupId]);

  // Load groups once a receipt is ready to be reviewed & uploaded
  useEffect(() => {
    if (receipt && groups.length === 0 && !isLoadingGroups) {
      loadUserGroups();
    }
  }, [receipt, groups.length, isLoadingGroups, loadUserGroups]);

  const handleCapturePhoto = async () => {
    if (!cameraRef.current || isCapturing || isPickingGallery) return;

    try {
      setIsCapturing(true);

      const captured = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        exif: false,
      });

      if (!captured?.uri) {
        Alert.alert('Capture Failed', 'Could not capture photo. Please try again.');
        return;
      }

      const validated = validateReceiptImage({
        uri: captured.uri,
        format: captured.format,
        width: captured.width,
        height: captured.height,
        source: 'camera',
      });

      if ('error' in validated) {
        Alert.alert('Invalid Receipt Photo', validated.error);
        return;
      }

      setIsTorchOn(false);
      setReceipt(validated.file);
    } catch {
      Alert.alert(
        'Camera Error',
        'Unable to capture photo. Make sure your camera is ready and try again.',
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const handlePickFromGallery = async () => {
    if (isPickingGallery || isCapturing) return;

    try {
      setIsPickingGallery(true);

      const libraryPermission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!libraryPermission.granted) {
        Alert.alert(
          'Permission Required',
          'Please allow photo library access to upload a receipt from your gallery.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
        allowsMultipleSelection: false,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      const validated = validateReceiptImage({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileName: asset.fileName,
        fileSize: asset.fileSize,
        width: asset.width,
        height: asset.height,
        source: 'gallery',
      });

      if ('error' in validated) {
        Alert.alert('Unsupported Receipt File', validated.error);
        return;
      }

      setIsTorchOn(false);
      setReceipt(validated.file);
    } catch {
      Alert.alert(
        'Gallery Error',
        'Unable to open gallery right now. Please try again.',
      );
    } finally {
      setIsPickingGallery(false);
    }
  };

  const handleShowTips = () => {
    Alert.alert(
      'Receipt Scanning Tips',
      '• Place the receipt on a flat, contrasting surface.\n• Make sure lighting is bright (or turn on flash).\n• Ensure item names, prices, and total are sharp and inside the frame.\n• Supported formats: JPG, PNG, or WebP, max 5 MB.',
    );
  };

  const handleUploadReceipt = async () => {
    if (!receipt || isUploading) return;

    if (!selectedGroupId) {
      Alert.alert(
        'Select a Group',
        'Please choose which group this receipt belongs to before uploading.',
      );
      return;
    }

    setIsUploading(true);

    try {
      const response = await uploadGroupReceipt(selectedGroupId, receipt);
      const scanRecord = response.data?.receipt_scan;
      const statusText = scanRecord?.status ?? 'pending';

      Alert.alert(
        'Receipt Uploaded',
        `Your receipt has been saved to the group (status: ${statusText}) and is ready for processing.`,
        [
          {
            text: 'Done',
            onPress: () => router.back(),
          },
        ],
      );
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401 || error.code === 'UNAUTHORIZED') {
          Alert.alert(
            'Session Expired',
            'Please sign in again to upload a receipt.',
            [
              {
                text: 'OK',
                onPress: () => router.replace('/(auth)/login'),
              },
            ],
          );
          return;
        }

        if (
          error.status === 403 ||
          error.code === 'FORBIDDEN' ||
          error.code === 'GROUP_ACCESS_INACTIVE'
        ) {
          Alert.alert(
            'Access Restricted',
            'You must be an active member of the selected group to upload a receipt.',
          );
          return;
        }

        if (error.code === 'FILE_TOO_LARGE') {
          Alert.alert(
            'File Too Large',
            'Receipt image size must be 5 MB or smaller. Try taking a new photo or choosing a smaller image.',
          );
          return;
        }

        if (error.code === 'INVALID_FILE_TYPE') {
          Alert.alert(
            'Unsupported Format',
            'Receipt image format must be JPG, PNG, or WebP.',
          );
          return;
        }

        Alert.alert('Upload Failed', error.message);
      } else {
        if (__DEV__) {
          console.warn('[BL-20] Receipt upload network error:', error);
        }
        Alert.alert(
          'Connection Error',
          'Unable to connect to the server. Please check your connection and try again.',
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  // =========================================================
  // VIEW B: RECEIPT PREVIEW, GROUP SELECTION & UPLOAD
  // =========================================================
  if (receipt) {
    const sizeText = formatFileSize(receipt.sizeBytes);
    const formatLabel =
      receipt.type === 'image/png'
        ? 'PNG'
        : receipt.type === 'image/webp'
          ? 'WebP'
          : 'JPG';
    const selectedGroupName =
      groups.find((g) => g.id === selectedGroupId)?.name ||
      (selectedGroupId === initialGroupId ? initialGroupName : '');

    return (
      <View style={styles.previewContainer}>
        <StatusBar style="light" />
        <GradientHeader
          title="Review receipt"
          onBack={() => {
            if (!isUploading) setReceipt(null);
          }}
          titleFontSize={18}
        />

        <View style={styles.previewPanel}>
          <ScrollView
            style={styles.previewScroll}
            contentContainerStyle={styles.previewScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Linked Transaction Context (when launched from BL-10 New Transaction) */}
            {linkedTransactionTitle ? (
              <View style={styles.transactionContextChip}>
                <Ionicons
                  name="receipt-outline"
                  size={15}
                  color={ThemeColors.primary}
                />
                <Text
                  style={styles.transactionContextText}
                  numberOfLines={1}
                >
                  Transaction: {linkedTransactionTitle}
                </Text>
              </View>
            ) : null}

            {/* Preview Image Card */}
            <View style={styles.previewImageCard}>
              <Image
                source={{ uri: receipt.uri }}
                style={styles.previewImage}
                resizeMode="contain"
              />
            </View>

            {/* File metadata & Retake/Gallery actions */}
            <View style={styles.previewMetaBar}>
              <View style={styles.validBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={ThemeColors.successText}
                />
                <Text style={styles.validBadgeText}>
                  {formatLabel}
                  {sizeText ? ` · ${sizeText}` : ''} ·{' '}
                  {receipt.source === 'camera' ? 'Camera' : 'Gallery'}
                </Text>
              </View>

              <View style={styles.retakeActions}>
                <Pressable
                  onPress={() => setReceipt(null)}
                  disabled={isUploading}
                  style={({ pressed }) => [
                    styles.miniActionChip,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="camera-outline"
                    size={15}
                    color={ThemeColors.primary}
                  />
                  <Text style={styles.miniActionText}>Retake</Text>
                </Pressable>

                <Pressable
                  onPress={handlePickFromGallery}
                  disabled={isUploading || isPickingGallery}
                  style={({ pressed }) => [
                    styles.miniActionChip,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="image-outline"
                    size={15}
                    color={ThemeColors.primary}
                  />
                  <Text style={styles.miniActionText}>Gallery</Text>
                </Pressable>
              </View>
            </View>

            {/* Target Group Selection */}
            <View style={styles.groupSection}>
              <View style={styles.groupSectionHeader}>
                <Text style={styles.groupSectionTitle}>Assign to group</Text>
                {selectedGroupName ? (
                  <Text style={styles.selectedGroupTag} numberOfLines={1}>
                    {selectedGroupName}
                  </Text>
                ) : null}
              </View>

              {isLoadingGroups && groups.length === 0 ? (
                <View style={styles.groupStateBox}>
                  <ActivityIndicator size="small" color={ThemeColors.primary} />
                  <Text style={styles.groupStateText}>Loading your groups...</Text>
                </View>
              ) : groupsError && groups.length === 0 ? (
                <View style={styles.groupErrorBox}>
                  <Text style={styles.groupErrorText}>{groupsError}</Text>
                  <Pressable onPress={loadUserGroups} style={styles.retryPill}>
                    <Text style={styles.retryPillText}>Retry</Text>
                  </Pressable>
                </View>
              ) : groups.length === 0 ? (
                <View style={styles.groupEmptyBox}>
                  <Text style={styles.groupStateText}>
                    You don't have any active group yet. Create a group first to
                    upload a receipt.
                  </Text>
                  <AppButton
                    title="Create Group"
                    variant="outline"
                    size="small"
                    onPress={() => router.push('/(groups)/create')}
                    style={styles.createGroupInlineBtn}
                  />
                </View>
              ) : (
                <View style={styles.groupChipsWrap}>
                  {groups.map((group) => {
                    const isSelected = selectedGroupId === group.id;
                    return (
                      <Pressable
                        key={group.id}
                        disabled={isUploading}
                        onPress={() => setSelectedGroupId(group.id)}
                        style={({ pressed }) => [
                          styles.groupChoiceChip,
                          isSelected && styles.groupChoiceChipSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.groupChoiceText,
                            isSelected && styles.groupChoiceTextSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {group.name}
                        </Text>
                        {isSelected ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={15}
                            color={ThemeColors.textOnPrimary}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Bottom Upload CTA */}
          <View
            style={[
              styles.previewBottomBar,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <AppButton
              title={isUploading ? 'Uploading receipt...' : 'Upload Receipt'}
              variant="primary"
              size="large"
              loading={isUploading}
              disabled={isUploading || !selectedGroupId}
              onPress={handleUploadReceipt}
            />
          </View>
        </View>
      </View>
    );
  }

  // =========================================================
  // VIEW A: LIVE CAMERA SCANNER (FIGMA PART 3a SCAN RECEIPT)
  // =========================================================
  const frameWidth = Math.min(width - 68, 300);

  return (
    <View style={styles.scannerRoot}>
      <StatusBar style="light" />

      {/* Camera viewport area */}
      <View style={styles.cameraStage}>
        {!permission ? (
          <View style={styles.permissionFallback}>
            <ActivityIndicator size="large" color={ThemeColors.textOnPrimary} />
          </View>
        ) : permission.granted ? (
          <CameraView
            ref={cameraRef}
            style={styles.cameraFill}
            facing="back"
            enableTorch={isTorchOn}
          />
        ) : (
          <View style={styles.permissionFallback}>
            <View style={styles.permissionIconCircle}>
              <Ionicons
                name="camera-outline"
                size={32}
                color={ThemeColors.textOnPrimary}
              />
            </View>
            <Text style={styles.permissionTitle}>Camera access needed</Text>
            <Text style={styles.permissionSubtitle}>
              Allow camera access to snap a photo of your receipt, or pick an
              existing receipt image from your gallery.
            </Text>
            <AppButton
              title="Allow Camera"
              variant="primary"
              size="medium"
              onPress={requestPermission}
              style={styles.permissionButton}
            />
            <Pressable
              onPress={handlePickFromGallery}
              style={styles.galleryFallbackLink}
            >
              <Text style={styles.galleryFallbackText}>
                Choose from gallery instead
              </Text>
            </Pressable>
          </View>
        )}

        {/* Sibling Overlay Controls (never passed as CameraView children) */}
        <View pointerEvents="box-none" style={styles.cameraOverlay}>
          {/* Top Bar */}
          <View
            style={[
              styles.topBar,
              { paddingTop: insets.top + 14 },
            ]}
          >
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [
                styles.circleOverlayBtn,
                pressed && styles.pressed,
              ]}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons
                name="chevron-back"
                size={21}
                color={ThemeColors.textPrimary}
              />
            </Pressable>

            <Text style={styles.scannerTitle}>Scan receipt</Text>

            <Pressable
              onPress={handleShowTips}
              style={({ pressed }) => [
                styles.circleOverlayBtn,
                pressed && styles.pressed,
              ]}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Scanning tips"
            >
              <Ionicons
                name="settings-outline"
                size={19}
                color={ThemeColors.textPrimary}
              />
            </Pressable>
          </View>

          {/* Center Corner Alignment Reticle (visible when camera active) */}
          {permission?.granted ? (
            <View pointerEvents="none" style={styles.frameContainer}>
              <View style={[styles.reticleBox, { width: frameWidth }]}>
                <View style={[styles.corner, styles.cornerTopLeft]} />
                <View style={[styles.corner, styles.cornerTopRight]} />
                <View style={[styles.corner, styles.cornerBottomLeft]} />
                <View style={[styles.corner, styles.cornerBottomRight]} />
              </View>
            </View>
          ) : (
            <View style={styles.frameContainer} />
          )}

          {/* Bottom-left Gallery & Bottom-right Flash buttons */}
          <View style={styles.floatingBottomControls}>
            <Pressable
              onPress={handlePickFromGallery}
              disabled={isPickingGallery || isCapturing}
              style={({ pressed }) => [
                styles.toolCircleBtn,
                pressed && styles.pressed,
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Choose receipt from gallery"
            >
              {isPickingGallery ? (
                <ActivityIndicator size="small" color={ThemeColors.primary} />
              ) : (
                <Ionicons
                  name="image-outline"
                  size={21}
                  color={ThemeColors.primary}
                />
              )}
            </Pressable>

            {permission?.granted ? (
              <Pressable
                onPress={() => setIsTorchOn((prev) => !prev)}
                disabled={isCapturing}
                style={({ pressed }) => [
                  styles.toolCircleBtn,
                  isTorchOn && styles.toolCircleBtnActive,
                  pressed && styles.pressed,
                ]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={isTorchOn ? 'Turn flash off' : 'Turn flash on'}
                accessibilityState={{ selected: isTorchOn }}
              >
                <Ionicons
                  name={isTorchOn ? 'flash' : 'flash-outline'}
                  size={21}
                  color={
                    isTorchOn ? ThemeColors.textOnPrimary : ThemeColors.primary
                  }
                />
              </Pressable>
            ) : (
              <View style={styles.toolSpacer} />
            )}
          </View>
        </View>
      </View>

      {/* Bottom White Shutter Panel (matches Figma Part 3a) */}
      <View
        style={[
          styles.shutterPanel,
          { paddingBottom: Math.max(insets.bottom, 20) + 8 },
        ]}
      >
        <Text style={styles.shutterHint}>Align receipt within the frame</Text>

        <Pressable
          onPress={
            permission?.granted ? handleCapturePhoto : handlePickFromGallery
          }
          disabled={isCapturing || isPickingGallery}
          style={({ pressed }) => [
            styles.shutterOuterRing,
            pressed && styles.shutterPressed,
            (isCapturing || isPickingGallery) && styles.shutterDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Capture receipt photo"
        >
          {isCapturing ? (
            <ActivityIndicator size="small" color={ThemeColors.primary} />
          ) : (
            <View style={styles.shutterInnerDot} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const CORNER_SIZE = 34;
const CORNER_THICKNESS = 4;
const CORNER_COLOR = '#8EB3DA';

const styles = StyleSheet.create({
  // Scanner View (View A)
  scannerRoot: {
    flex: 1,
    backgroundColor: '#111827',
  },
  cameraStage: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#162332',
  },
  cameraFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  cameraOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.screenHorizontal,
  },
  circleOverlayBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
  },
  scannerTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    color: ThemeColors.textOnPrimary,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  frameContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  reticleBox: {
    aspectRatio: 0.72,
    maxHeight: '86%',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: CORNER_COLOR,
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderTopLeftRadius: 14,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderTopRightRadius: 14,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderBottomLeftRadius: 14,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderBottomRightRadius: 14,
  },
  floatingBottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingBottom: 20,
  },
  toolCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  toolCircleBtnActive: {
    backgroundColor: ThemeColors.primary,
  },
  toolSpacer: {
    width: 44,
    height: 44,
  },
  shutterPanel: {
    backgroundColor: ThemeColors.surface,
    paddingTop: 20,
    alignItems: 'center',
    gap: 14,
  },
  shutterHint: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textSecondary,
  },
  shutterOuterRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 5,
    borderColor: ThemeColors.primary,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInnerDot: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: ThemeColors.surface,
  },
  shutterPressed: {
    transform: [{ scale: 0.94 }],
    backgroundColor: ThemeColors.primarySoft,
  },
  shutterDisabled: {
    opacity: 0.6,
  },

  // Permission fallback
  permissionFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  permissionIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  permissionTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    color: ThemeColors.textOnPrimary,
    textAlign: 'center',
  },
  permissionSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255, 255, 255, 0.82)',
    textAlign: 'center',
  },
  permissionButton: {
    marginTop: 8,
    width: 'auto',
    minWidth: 172,
    paddingHorizontal: 24,
  },
  galleryFallbackLink: {
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  galleryFallbackText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: CORNER_COLOR,
  },

  // Preview View (View B)
  previewContainer: {
    flex: 1,
    backgroundColor: ThemeColors.background,
  },
  previewPanel: {
    flex: 1,
    marginTop: -24,
    backgroundColor: ThemeColors.background,
    borderTopLeftRadius: Radius.panel,
    borderTopRightRadius: Radius.panel,
    overflow: 'hidden',
  },
  previewScroll: {
    flex: 1,
  },
  previewScrollContent: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 22,
    paddingBottom: 24,
  },
  previewImageCard: {
    width: '100%',
    height: 300,
    borderRadius: Radius.xl,
    backgroundColor: '#162332',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: ThemeColors.divider,
  },
  transactionContextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ThemeColors.primarySoft,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  transactionContextText: {
    flex: 1,
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.primaryDark,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewMetaBar: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  validBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D9F5E6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  validBadgeText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.successText,
  },
  retakeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ThemeColors.surface,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  miniActionText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.primary,
  },
  groupSection: {
    marginTop: 22,
  },
  groupSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 10,
  },
  groupSectionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
  },
  selectedGroupTag: {
    flex: 1,
    textAlign: 'right',
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.accentTeal,
  },
  groupStateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    padding: 16,
  },
  groupEmptyBox: {
    alignItems: 'center',
    gap: 10,
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    padding: 16,
  },
  groupStateText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  createGroupInlineBtn: {
    width: 'auto',
    minWidth: 140,
    paddingHorizontal: 18,
  },
  groupErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: ThemeColors.dangerSoft,
    borderRadius: Radius.lg,
    padding: 12,
  },
  groupErrorText: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  retryPill: {
    backgroundColor: ThemeColors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  retryPillText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  groupChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  groupChoiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ThemeColors.surface,
    borderWidth: 1,
    borderColor: ThemeColors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxWidth: '100%',
  },
  groupChoiceChipSelected: {
    backgroundColor: ThemeColors.primary,
    borderColor: ThemeColors.primary,
  },
  groupChoiceText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    color: ThemeColors.textPrimary,
    flexShrink: 1,
  },
  groupChoiceTextSelected: {
    color: ThemeColors.textOnPrimary,
  },
  previewBottomBar: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 12,
    backgroundColor: ThemeColors.background,
    borderTopWidth: 1,
    borderTopColor: ThemeColors.divider,
  },
  pressed: {
    opacity: 0.75,
  },
});
