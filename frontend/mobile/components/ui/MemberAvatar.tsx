import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { FontFamilies, ThemeColors } from '@/constants/theme';
import { resolveAvatarUrl } from '@/services/user.service';

const FALLBACK_PALETTE = [
  '#30547C',
  '#2E6E8E',
  '#456990',
  '#3B7A8C',
  '#26466D',
  '#52799B',
];

function getInitials(name?: string | null): string {
  if (!name?.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getColorForSeed(seed?: string | null): string {
  if (!seed) return ThemeColors.primary;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
}

type MemberAvatarProps = {
  uri?: string | null;
  name?: string | null;
  seed?: string | null;
  size?: number;
  borderWidth?: number;
  borderColor?: string;
  style?: ViewStyle;
};

export default function MemberAvatar({
  uri,
  name,
  seed,
  size = 40,
  borderWidth = 0,
  borderColor = ThemeColors.surface,
  style,
}: MemberAvatarProps) {
  const radius = size / 2;
  const fontSize = Math.max(Math.round(size * 0.36), 11);
  const resolvedUri = resolveAvatarUrl(uri);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth,
          borderColor,
          backgroundColor: resolvedUri
            ? ThemeColors.surfacePlaceholder
            : getColorForSeed(seed ?? name),
        },
        style,
      ]}
    >
      {resolvedUri ? (
        <Image
          source={{ uri: resolvedUri }}
          style={{ width: '100%', height: '100%', borderRadius: radius }}
          resizeMode="cover"
        />
      ) : (
        <Text style={[styles.initials, { fontSize }]} numberOfLines={1}>
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    fontFamily: FontFamilies.bold,
    color: ThemeColors.textOnPrimary,
  },
});
