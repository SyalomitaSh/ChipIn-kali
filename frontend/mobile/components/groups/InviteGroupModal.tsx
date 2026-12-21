import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';

import MemberAvatar from '@/components/ui/MemberAvatar';
import QRCodeSvg from '@/components/ui/QRCodeSvg';
import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';
import {
  buildDisplayInviteLink,
  buildQrInviteValue,
} from '@/services/invite.service';

const BL05_COLORS = {
  primary: ThemeColors.primary,
  primaryDark: ThemeColors.primaryDark,
  primarySoft: ThemeColors.primarySoft,
  border: ThemeColors.border,
  divider: ThemeColors.divider,
  textPrimary: ThemeColors.textPrimary,
  textSecondary: ThemeColors.textSecondary,
  textMuted: ThemeColors.textMuted,
} as const;

type DummySearchFriend = {
  id: string;
  name: string;
  username: string;
  avatar: string;
};

// Temporary UI-only friend search list matching Figma BL-05 (2) until BE exposes a user/friend search endpoint.
const DUMMY_FRIENDS: DummySearchFriend[] = [
  {
    id: 'friend-1',
    name: 'Nitha',
    username: 'nithasari.wandijaya',
    avatar: 'https://i.pravatar.cc/150?img=47',
  },
  {
    id: 'friend-2',
    name: 'Jibral',
    username: 'jibral_m',
    avatar: 'https://i.pravatar.cc/150?img=12',
  },
  {
    id: 'friend-3',
    name: 'Kevin',
    username: 'kevin_l',
    avatar: 'https://i.pravatar.cc/150?img=13',
  },
  {
    id: 'friend-4',
    name: 'Kenshin',
    username: 'kenshin_t',
    avatar: 'https://i.pravatar.cc/150?img=14',
  },
  {
    id: 'friend-5',
    name: 'Syalo',
    username: 'syalomita',
    avatar: 'https://i.pravatar.cc/150?img=15',
  },
];

type ModalViewMode = 'search' | 'qr';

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
  const [viewMode, setViewMode] = useState<ModalViewMode>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  useEffect(() => {
    if (!visible) {
      setViewMode('search');
      setSearchQuery('');
      setCopiedType(null);
    }
  }, [visible]);

  useEffect(() => {
    if (!copiedType) return;
    const timer = setTimeout(() => setCopiedType(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedType]);

  const trimmedQuery = searchQuery.trim().toLowerCase().replace(/^@/, '');

  const filteredFriends = useMemo(() => {
    if (!trimmedQuery) return [];
    return DUMMY_FRIENDS.filter(
      (friend) =>
        friend.name.toLowerCase().includes(trimmedQuery) ||
        friend.username.toLowerCase().includes(trimmedQuery),
    ).slice(0, 3);
  }, [trimmedQuery]);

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
      // User dismissed share sheet
    }
  };

  const handlePressAddFriend = (friend: DummySearchFriend) => {
    Alert.alert(
      'Invite via Link',
      `Direct invite for @${friend.username} will be enabled once user search is available on backend. For now, share the group link or QR code below!`,
    );
  };

  const renderInviteLinkFooter = (showCenteredLabel: boolean) => (
    <View style={styles.footerBlock}>
      {showCenteredLabel ? (
        <View style={styles.qrDividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.qrDividerText}>or share this invite link</Text>
          <View style={styles.dividerLine} />
        </View>
      ) : (
        <View style={styles.plainDivider} />
      )}

      {joinCode ? (
        <>
          <View style={styles.linkRow}>
            <View style={styles.linkLeft}>
              <Ionicons
                name="link-outline"
                size={18}
                color={BL05_COLORS.primary}
              />
              <Text
                style={styles.linkText}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {displayLink}
              </Text>
            </View>

            <Pressable
              onPress={handleCopyLink}
              style={({ pressed }) => [
                styles.copyButton,
                pressed && styles.pressed,
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Copy invite link"
            >
              <Ionicons
                name={
                  copiedType === 'link'
                    ? 'checkmark-circle'
                    : 'copy-outline'
                }
                size={16}
                color={
                  copiedType === 'link'
                    ? ThemeColors.success
                    : BL05_COLORS.textSecondary
                }
              />
              <Text
                style={[
                  styles.copyButtonText,
                  copiedType === 'link' && styles.copiedText,
                ]}
              >
                {copiedType === 'link' ? 'Copied' : 'Copy'}
              </Text>
            </Pressable>
          </View>

          {/* Compact Code Copy + OS Share row */}
          <View style={styles.metaRow}>
            <Pressable
              onPress={handleCopyCode}
              style={({ pressed }) => [
                styles.metaChip,
                pressed && styles.pressed,
              ]}
              hitSlop={6}
            >
              <Text style={styles.metaChipText}>
                {copiedType === 'code' ? 'Code copied!' : `Code: ${joinCode}`}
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
                size={14}
                color={BL05_COLORS.primary}
              />
              <Text style={styles.shareChipText}>Share</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={styles.unavailableInlineText}>
          Invite link is not synced yet for this older group. Newly created
          groups automatically include an invite link & QR code.
        </Text>
      )}
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close Add Members modal"
        />

        <View style={styles.card}>
          {viewMode === 'search' ? (
            <>
              {/* BL-05 (1) & (2): Header with title left + QR button right */}
              <View style={styles.searchHeaderRow}>
                <View style={styles.searchHeaderText}>
                  <Text style={styles.titleLeft}>Add Members</Text>
                  <Text style={styles.subtitleLeft}>
                    Select friends or share an invite
                  </Text>
                </View>

                <Pressable
                  onPress={() => setViewMode('qr')}
                  style={({ pressed }) => [
                    styles.qrToggleBtn,
                    pressed && styles.pressed,
                  ]}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Show QR code"
                >
                  <Ionicons
                    name="qr-code-outline"
                    size={19}
                    color={BL05_COLORS.primary}
                  />
                </Pressable>
              </View>

              {/* Search pill input */}
              <View style={styles.searchInputBox}>
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={BL05_COLORS.textSecondary}
                />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search friends or @username"
                  placeholderTextColor={BL05_COLORS.textMuted}
                  style={styles.searchInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                />
                {searchQuery.length > 0 ? (
                  <Pressable
                    onPress={() => setSearchQuery('')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                  >
                    <Ionicons
                      name="close-circle"
                      size={17}
                      color={BL05_COLORS.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              {/* BL-05 (2): Search results when typing */}
              {trimmedQuery.length > 0 ? (
                <View style={styles.resultsContainer}>
                  {filteredFriends.length > 0 ? (
                    filteredFriends.map((friend) => (
                      <View key={friend.id} style={styles.friendRow}>
                        <MemberAvatar
                          uri={friend.avatar}
                          name={friend.name}
                          seed={friend.id}
                          size={40}
                        />
                        <View style={styles.friendInfo}>
                          <Text style={styles.friendName} numberOfLines={1}>
                            {friend.name}
                          </Text>
                          <Text style={styles.friendUsername} numberOfLines={1}>
                            @{friend.username}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => handlePressAddFriend(friend)}
                          style={({ pressed }) => [
                            styles.addPillBtn,
                            pressed && styles.pressed,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Add ${friend.name}`}
                        >
                          <Ionicons
                            name="add"
                            size={14}
                            color={ThemeColors.textOnPrimary}
                          />
                          <Text style={styles.addPillText}>Add</Text>
                        </Pressable>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.emptySearchText}>
                      No matching friends found. Share the invite link below.
                    </Text>
                  )}
                </View>
              ) : null}

              {/* Bottom invite link bar */}
              {renderInviteLinkFooter(false)}
            </>
          ) : (
            <>
              {/* BL-05 (3): QR View */}
              <View style={styles.qrTopActions}>
                <Pressable
                  onPress={() => setViewMode('search')}
                  style={({ pressed }) => [
                    styles.qrNavBtn,
                    pressed && styles.pressed,
                  ]}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Back to search"
                >
                  <Ionicons
                    name="chevron-back"
                    size={18}
                    color={BL05_COLORS.primary}
                  />
                </Pressable>

                <Pressable
                  onPress={onClose}
                  style={({ pressed }) => [
                    styles.qrNavBtn,
                    pressed && styles.pressed,
                  ]}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Ionicons
                    name="close"
                    size={18}
                    color={BL05_COLORS.textSecondary}
                  />
                </Pressable>
              </View>

              <Text style={styles.titleCenter}>Add Members</Text>
              <Text style={styles.subtitleCenter}>
                Scan this QR code to join the group instantly
              </Text>

              {joinCode ? (
                <View style={styles.qrFrame}>
                  <QRCodeSvg
                    value={qrValue}
                    size={172}
                    color="#111827"
                    backgroundColor="#FFFFFF"
                  />
                </View>
              ) : (
                <View style={styles.qrUnavailableBox}>
                  <Ionicons
                    name="qr-code-outline"
                    size={40}
                    color={BL05_COLORS.textMuted}
                  />
                  <Text style={styles.qrUnavailableTitle}>
                    QR code unavailable
                  </Text>
                </View>
              )}

              {renderInviteLinkFooter(true)}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(26, 47, 72, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: ThemeColors.surface,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 22,
    elevation: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
  },

  // BL-05 (1) Search view header
  searchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  searchHeaderText: {
    flex: 1,
  },
  titleLeft: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    lineHeight: 23,
    color: BL05_COLORS.primaryDark,
  },
  subtitleLeft: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BL05_COLORS.textSecondary,
    marginTop: 2,
  },
  qrToggleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: BL05_COLORS.border,
    backgroundColor: ThemeColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Search Input
  searchInputBox: {
    minHeight: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: BL05_COLORS.border,
    backgroundColor: ThemeColors.surface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    color: BL05_COLORS.textPrimary,
    paddingVertical: 9,
  },

  // BL-05 (2) Friend Search Results
  resultsContainer: {
    marginTop: 14,
    gap: 10,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  friendInfo: {
    flex: 1,
  },
  friendName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: BL05_COLORS.textPrimary,
  },
  friendUsername: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    lineHeight: 15,
    color: BL05_COLORS.textSecondary,
  },
  addPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: BL05_COLORS.primary,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  addPillText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: ThemeColors.textOnPrimary,
  },
  emptySearchText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: BL05_COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: 6,
  },

  // BL-05 (3) QR View
  qrTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  qrNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: BL05_COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCenter: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    lineHeight: 23,
    color: BL05_COLORS.primaryDark,
    textAlign: 'center',
  },
  subtitleCenter: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BL05_COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  qrFrame: {
    alignSelf: 'center',
    backgroundColor: ThemeColors.surface,
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE6F0',
    elevation: 3,
    shadowColor: BL05_COLORS.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  qrUnavailableBox: {
    alignSelf: 'center',
    width: 190,
    height: 170,
    borderRadius: 20,
    backgroundColor: BL05_COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  qrUnavailableTitle: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: BL05_COLORS.textSecondary,
  },

  // Footer Invite Link Bar
  footerBlock: {
    marginTop: 18,
  },
  plainDivider: {
    height: 1,
    backgroundColor: BL05_COLORS.divider,
    marginBottom: 14,
  },
  qrDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: BL05_COLORS.divider,
  },
  qrDividerText: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: BL05_COLORS.textMuted,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  linkLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkText: {
    flex: 1,
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    color: BL05_COLORS.textPrimary,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.sm,
  },
  copyButtonText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: BL05_COLORS.textSecondary,
  },
  copiedText: {
    color: ThemeColors.accentTeal,
    fontFamily: FontFamilies.semiBold,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10,
  },
  metaChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: BL05_COLORS.primarySoft,
  },
  metaChipText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: BL05_COLORS.primary,
  },
  shareChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: BL05_COLORS.border,
    backgroundColor: ThemeColors.surface,
  },
  shareChipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    color: BL05_COLORS.primary,
  },
  unavailableInlineText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: BL05_COLORS.textSecondary,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
