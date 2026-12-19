import {
  ActivityIndicator,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppButton from '@/components/ui/AppButton';
import {
  FontFamilies,
  Radius,
  Spacing,
  ThemeColors,
} from '@/constants/theme';
import type {
  GroupSettlementStatus,
  MyGroupSummary,
} from '@/services/group.service';

type GroupsSectionProps = {
  groups: MyGroupSummary[];
  backgroundUrlMap: Record<string, string>;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onCreateGroup: () => void;
  onViewAll: () => void;
  onPressGroup: (group: MyGroupSummary) => void;
};

function getStatusBadgeMeta(status: GroupSettlementStatus): {
  label: string;
  badgeStyle: 'paidBadge' | 'pendingBadge' | 'noBillsBadge';
  textStyle: 'paidText' | 'pendingText' | 'noBillsText';
} {
  switch (status) {
    case 'settled':
      return {
        label: 'Settled',
        badgeStyle: 'paidBadge',
        textStyle: 'paidText',
      };
    case 'unsettled':
      return {
        label: 'Unsettled',
        badgeStyle: 'pendingBadge',
        textStyle: 'pendingText',
      };
    case 'no_bills':
      return {
        label: 'No Bills',
        badgeStyle: 'noBillsBadge',
        textStyle: 'noBillsText',
      };
  }
}

export default function GroupsSection({
  groups,
  backgroundUrlMap,
  isLoading,
  error,
  onRetry,
  onCreateGroup,
  onViewAll,
  onPressGroup,
}: GroupsSectionProps) {
  const previewGroups = groups.slice(0, 5);
  const renderCardInner = (group: MyGroupSummary, hasBackgroundImage: boolean) => {
    const badgeMeta = getStatusBadgeMeta(group.settlement_status);
    const memberLabel =
      group.total_members === 1
        ? '1 member'
        : `${group.total_members} members`;
    const billLabel =
      group.total_bills === 1 ? '1 bill' : `${group.total_bills} bills`;

    return (
      <View
        style={[
          styles.cardInner,
          hasBackgroundImage && styles.cardScrim,
        ]}
      >
        {/* Top row: Group name and total bills */}
        <View style={styles.cardTop}>
          <Text
            style={[
              styles.groupName,
              hasBackgroundImage && styles.lightText,
            ]}
            numberOfLines={1}
          >
            {group.name}
          </Text>

          <Text
            style={[
              styles.billCount,
              hasBackgroundImage && styles.lightSubtleText,
            ]}
          >
            {billLabel}
          </Text>
        </View>

        {/* Optional group description */}
        {group.description ? (
          <Text
            style={[
              styles.groupDescription,
              hasBackgroundImage && styles.lightSubtleText,
            ]}
            numberOfLines={1}
          >
            {group.description}
          </Text>
        ) : null}

        {/* Bottom row: Members count and settlement status */}
        <View style={styles.cardBottom}>
          <View
            style={[
              styles.memberChip,
              hasBackgroundImage && styles.memberChipOnImage,
            ]}
          >
            <Ionicons
              name="people-outline"
              size={14}
              color={
                hasBackgroundImage
                  ? ThemeColors.textOnPrimary
                  : ThemeColors.primaryDark
              }
            />
            <Text
              style={[
                styles.memberChipText,
                hasBackgroundImage && styles.lightText,
              ]}
            >
              {memberLabel}
            </Text>
          </View>

          <View style={[styles.statusBadge, styles[badgeMeta.badgeStyle]]}>
            <Text style={[styles.statusText, styles[badgeMeta.textStyle]]}>
              {badgeMeta.label}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Your Groups</Text>

        <Pressable
          onPress={onViewAll}
          style={({ pressed }) => [
            styles.viewAllButton,
            pressed && styles.viewAllPressed,
          ]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="View all groups"
        >
          <Text style={styles.viewAllText}>View All</Text>
          <Ionicons
            name="arrow-forward"
            size={12}
            color={ThemeColors.textPlaceholder}
          />
        </Pressable>
      </View>

      {isLoading && groups.length === 0 ? (
        <View style={styles.stateCard}>
          <ActivityIndicator size="small" color={ThemeColors.primary} />
          <Text style={styles.stateSubtitle}>Loading your groups...</Text>
        </View>
      ) : error && groups.length === 0 ? (
        <View style={styles.stateCard}>
          <Ionicons
            name="cloud-offline-outline"
            size={28}
            color={ThemeColors.danger}
          />
          <Text style={styles.stateTitle}>Unable to load groups</Text>
          <Text style={styles.stateSubtitle}>{error}</Text>
          <AppButton
            title="Try Again"
            variant="outline"
            size="small"
            onPress={onRetry}
            style={styles.stateButton}
          />
        </View>
      ) : groups.length === 0 ? (
        <View style={styles.stateCard}>
          <View style={styles.emptyIconCircle}>
            <Ionicons
              name="people-outline"
              size={24}
              color={ThemeColors.primary}
            />
          </View>
          <Text style={styles.stateTitle}>No groups yet</Text>
          <Text style={styles.stateSubtitle}>
            Create your first group to start splitting bills with friends.
          </Text>
          <AppButton
            title="Create Group"
            variant="primary"
            size="small"
            onPress={onCreateGroup}
            style={styles.stateButton}
          />
        </View>
      ) : (
        <View style={styles.groupsList}>
          {error ? (
            <Pressable style={styles.inlineWarning} onPress={onRetry}>
              <Ionicons
                name="alert-circle-outline"
                size={15}
                color={ThemeColors.danger}
              />
              <Text style={styles.inlineWarningText} numberOfLines={1}>
                Could not refresh. Tap to retry.
              </Text>
            </Pressable>
          ) : null}

          {previewGroups.map((group) => {
            const backgroundUrl = group.background_id
              ? backgroundUrlMap[group.background_id]
              : undefined;

            if (backgroundUrl) {
              return (
                <Pressable
                  key={group.id}
                  onPress={() => onPressGroup(group)}
                  style={({ pressed }) => [pressed && styles.groupCardPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Open group ${group.name}`}
                >
                  <ImageBackground
                    source={{ uri: backgroundUrl }}
                    style={styles.groupCard}
                    imageStyle={styles.groupCardImage}
                    resizeMode="cover"
                  >
                    {renderCardInner(group, true)}
                  </ImageBackground>
                </Pressable>
              );
            }

            return (
              <Pressable
                key={group.id}
                onPress={() => onPressGroup(group)}
                style={({ pressed }) => [
                  styles.groupCard,
                  pressed && styles.groupCardPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Open group ${group.name}`}
              >
                {renderCardInner(group, false)}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 22,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textHeading,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewAllPressed: {
    opacity: 0.7,
  },
  viewAllText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textPlaceholder,
  },
  stateCard: {
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: ThemeColors.divider,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ThemeColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  stateTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: ThemeColors.textPrimary,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    color: ThemeColors.textSecondary,
    textAlign: 'center',
  },
  stateButton: {
    marginTop: 6,
    width: 'auto',
    minWidth: 140,
    paddingHorizontal: 20,
  },
  inlineWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ThemeColors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  inlineWarningText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.danger,
  },
  groupsList: {
    flexDirection: 'column',
    gap: 12,
  },
  groupCard: {
    width: '100%',
    minHeight: 104,
    borderRadius: Radius.lg,
    backgroundColor: ThemeColors.surfaceCardBlue,
    overflow: 'hidden',
  },
  groupCardPressed: {
    opacity: 0.85,
  },
  groupCardImage: {
    borderRadius: Radius.lg,
  },
  cardInner: {
    flex: 1,
    minHeight: 104,
    padding: 15,
    justifyContent: 'space-between',
    gap: 10,
  },
  cardScrim: {
    backgroundColor: 'rgba(23, 45, 66, 0.48)',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  groupName: {
    flex: 1,
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    color: ThemeColors.primaryDark,
  },
  billCount: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: ThemeColors.textHeading,
  },
  groupDescription: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: ThemeColors.textSecondary,
    marginTop: -4,
  },
  lightText: {
    color: ThemeColors.textOnPrimary,
  },
  lightSubtleText: {
    color: 'rgba(255, 255, 255, 0.88)',
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  memberChipOnImage: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  memberChipText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.primaryDark,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  pendingBadge: {
    backgroundColor: ThemeColors.pending,
  },
  paidBadge: {
    backgroundColor: ThemeColors.success,
  },
  noBillsBadge: {
    backgroundColor: ThemeColors.surface,
  },
  statusText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
  },
  pendingText: {
    color: ThemeColors.pendingText,
  },
  paidText: {
    color: ThemeColors.successText,
  },
  noBillsText: {
    color: ThemeColors.textSecondary,
  },
});
