import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FontFamilies, Spacing, ThemeColors } from '@/constants/theme';

const friends = [
  {
    id: '1',
    name: 'Jibral',
    avatar: 'https://i.pravatar.cc/150?img=12',
  },
  {
    id: '2',
    name: 'Geva',
    avatar: 'https://i.pravatar.cc/150?img=11',
  },
  {
    id: '3',
    name: 'Kevin',
    avatar: 'https://i.pravatar.cc/150?img=13',
  },
  {
    id: '4',
    name: 'Syalo',
    avatar: 'https://i.pravatar.cc/150?img=14',
  },
];

export default function FriendsSection() {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Your Friends</Text>

        <Pressable
          style={({ pressed }) => [
            styles.viewAll,
            pressed && styles.viewAllPressed,
          ]}
          hitSlop={8}
        >
          <Text style={styles.viewAllText}>View All</Text>
          <Ionicons
            name="arrow-forward"
            size={12}
            color={ThemeColors.textPlaceholder}
          />
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.friendsList}
      >
        {friends.map((friend) => (
          <View key={friend.id} style={styles.friendItem}>
            <View style={styles.avatarShadow}>
              <Image
                source={{ uri: friend.avatar }}
                style={styles.avatar}
              />
            </View>

            <Text style={styles.friendName} numberOfLines={1}>
              {friend.name}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.screenHorizontal,
    paddingTop: 20,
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
  viewAll: {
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
  friendsList: {
    gap: 14,
    paddingVertical: 4,
  },
  friendItem: {
    alignItems: 'center',
    width: 56,
  },
  avatarShadow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ThemeColors.surface,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 3,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#D5E0E8',
  },
  friendName: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    color: ThemeColors.textHeading,
    marginTop: 6,
    textAlign: 'center',
  },
});
