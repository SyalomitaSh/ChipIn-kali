import { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';

import AppButton from '@/components/ui/AppButton';
import QRCodeSvg from '@/components/ui/QRCodeSvg';
import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';
import {
  buildDisplayInviteLink,
  buildQrInviteValue,
} from '@/services/invite.service';

type InviteGroupModalProps = {
  visible: boolean;
  groupName: string;
  joinCode: string | null;
  onClose: () => void;
};

export default function InviteGroupModal({
  visible,
  groupName,
  joinCode,
  onClose,
}: InviteGroupModalProps) {
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  useEffect(() => {
    if (!visible) {
      setCopiedType(null);
    }
  }, [visible]);

  useEffect(() => {
    if (!copiedType) return;
    const timer = setTimeout(() => setCopiedType(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedType]);

  const displayLink = joinCode ? buildDisplayInviteLink(joinCode) : '';
  const qrValue = joinCode ? buildQrInviteValue(joinCode) : '';

  const handleCopyLink = async () => {
    if (!joinCode) return;
    try {
      await Clipboard.setStringAsync(displayLink);
      setCopiedType('link');
    } catch {
      Alert.alert('Copy Failed', 'Unable to copy the invite link.');
    }
  };

  const handleCopyCode = async () => {
    if (!joinCode) return;
    try {
      await Clipboard.setStringAsync(joinCode);
      setCopiedType('code');
    } catch {
      Alert.alert('Copy Failed', 'Unable to copy the invite code.');
    }
  };

  const handleShareInvite = async () => {
    if (!joinCode) return;
    try {
      await Share.share({
        message: `Join my Chip-In group "${groupName}"!\nLink: ${displayLink}\nCode: ${joinCode}`,
      });
    } catch {
      // User canceled or native share sheet unavailable
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close invite modal"
        />

        <View style={styles.card}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressed,
            ]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons
              name="close"
              size={18}
              color={ThemeColors.textSecondary}
            />
          </Pressable>

          <Text style={styles.title}>Invite to Group</Text>

          {joinCode ? (
            <>
              <Text style={styles.subtitle}>
                Scan this QR code to join the group instantly
              </Text>

              {/* QR Code Card */}
              <View style={styles.qrFrame}>
                <QRCodeSvg
                  value={qrValue}
                  size={172}
                  color="#111827"
                  backgroundColor="#FFFFFF"
                />
              </View>

              {/* Divider */}
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or share this invite link</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Copyable invite link box (matches Figma) */}
              <Pressable
                onPress={handleCopyLink}
                style={({ pressed }) => [
                  styles.linkBox,
                  pressed && styles.linkBoxPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Copy invite link"
              >
                <Text
                  style={styles.linkText}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {displayLink}
                </Text>

                <Ionicons
                  name={
                    copiedType === 'link'
                      ? 'checkmark-circle'
                      : 'copy-outline'
                  }
                  size={19}
                  color={
                    copiedType === 'link'
                      ? ThemeColors.success
                      : ThemeColors.primary
                  }
                />
              </Pressable>

              {/* Code & Share row */}
              <View style={styles.metaRow}>
                <Pressable
                  onPress={handleCopyCode}
                  style={({ pressed }) => [
                    styles.codeChip,
                    pressed && styles.pressed,
                  ]}
                  hitSlop={6}
                >
                  <Text style={styles.codeLabel}>
                    {copiedType === 'code'
                      ? 'Code copied!'
                      : `Code: ${joinCode}`}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleShareInvite}
                  style={({ pressed }) => [
                    styles.shareChip,
                    pressed && styles.pressed,
                  ]}
                  hitSlop={6}
                >
                  <Ionicons
                    name="share-social-outline"
                    size={15}
                    color={ThemeColors.primary}
                  />
                  <Text style={styles.shareChipText}>Share</Text>
                </Pressable>
              </View>

              {copiedType === 'link' ? (
                <Text style={styles.copiedFeedback}>
                  Invite link copied to clipboard
                </Text>
              ) : null}
            </>
          ) : (
            <View style={styles.unavailableBox}>
              <View style={styles.unavailableIcon}>
                <Ionicons
                  name="link-outline"
                  size={24}
                  color={ThemeColors.primary}
                />
              </View>
              <Text style={styles.unavailableTitle}>
                Invite code not available yet
              </Text>
              <Text style={styles.unavailableMessage}>
                This group was created earlier and its invite code has not been
                synced yet. Newly created groups automatically include an invite
                code and QR.
              </Text>
              <AppButton
                title="Close"
                variant="primary"
                size="small"
                onPress={onClose}
                style={styles.unavailableButton}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(23, 45, 66, 0.42)',
  },
  card: {
    width: '100%',
    maxWidth: 356,
    backgroundColor: '#EDF4F8',
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 24,
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  closeButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    lineHeight: 23,
    color: ThemeColors.primaryDark,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
    marginTop: 5,
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  qrFrame: {
    backgroundColor: ThemeColors.surface,
    borderRadius: 22,
    padding: 16,
    elevation: 4,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  dividerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 14,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#CFDCE5',
  },
  dividerText: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textMuted,
  },
  linkBox: {
    width: '100%',
    minHeight: 46,
    borderRadius: Radius.lg,
    backgroundColor: ThemeColors.surface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: '#DCE8F0',
  },
  linkBoxPressed: {
    backgroundColor: '#F7FBFE',
  },
  linkText: {
    flex: 1,
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.textPrimary,
  },
  metaRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10,
  },
  codeChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: '#D7E5EE',
  },
  codeLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.textSecondary,
  },
  shareChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: ThemeColors.surface,
    borderWidth: 1,
    borderColor: '#D7E5EE',
  },
  shareChipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: ThemeColors.primary,
  },
  copiedFeedback: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.accentTeal,
    marginTop: 10,
  },
  unavailableBox: {
    width: '100%',
    alignItems: 'center',
    marginTop: 16,
    gap: 8,
  },
  unavailableIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  unavailableTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
    textAlign: 'center',
  },
  unavailableMessage: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  unavailableButton: {
    marginTop: 8,
    width: 'auto',
    minWidth: 120,
    paddingHorizontal: 24,
  },
  pressed: {
    opacity: 0.75,
  },
});
