import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { FontFamilies, Radius, ThemeColors } from '@/constants/theme';

const TAB_BAR_CONTENT_HEIGHT = 64;
const BUMP_HEIGHT = 26;
const FAB_SIZE = 58;

type MenuActionItem = {
  key: 'Scan Receipt' | 'Add Friend' | 'Create Group' | 'Join Group';
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const NEW_MENU_ITEMS: MenuActionItem[] = [
  { key: 'Scan Receipt', label: 'Scan Receipt', icon: 'scan-outline' },
  { key: 'Add Friend', label: 'Add Friend', icon: 'person-add-outline' },
  { key: 'Create Group', label: 'Create Group', icon: 'people-outline' },
  { key: 'Join Group', label: 'Join Group', icon: 'enter-outline' },
];

export default function TabLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const isGroupsListRoute = pathname === '/groups';

  const bottomInset = Math.max(insets.bottom, 8);
  const tabBarHeight = TAB_BAR_CONTENT_HEIGHT + bottomInset;
  const svgHeight = tabBarHeight + BUMP_HEIGHT;
  const fabBottom = tabBarHeight + BUMP_HEIGHT - 2 - FAB_SIZE;
  const menuBottom = tabBarHeight + BUMP_HEIGHT + 12;
  const menuWidth = Math.min(Math.max(width * 0.46, 176), 220);

  // Dynamic curved SVG path tailored to actual screen width and bottom inset
  const tabBarPath = useMemo(() => {
    const safeWidth = Math.max(width, 320);
    const center = safeWidth / 2;
    const notchHalf = 44;

    return [
      `M 0 ${BUMP_HEIGHT}`,
      `H ${center - notchHalf}`,
      `C ${center - 24} ${BUMP_HEIGHT}, ${center - 28} 0, ${center} 0`,
      `C ${center + 28} 0, ${center + 24} ${BUMP_HEIGHT}, ${center + notchHalf} ${BUMP_HEIGHT}`,
      `H ${safeWidth}`,
      `V ${svgHeight}`,
      'H 0',
      'Z',
    ].join(' ');
  }, [width, svgHeight]);

  // Animation values
  const animation = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    animation.value = withTiming(isNewMenuOpen ? 1 : 0, {
      duration: 220,
    });

    scale.value = withSpring(isNewMenuOpen ? 1.06 : 1, {
      damping: 14,
      stiffness: 200,
    });
  }, [isNewMenuOpen, animation, scale]);

  const horizontalLineStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${interpolate(animation.value, [0, 1], [0, 45])}deg`,
      },
    ],
  }));

  const verticalLineStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${interpolate(animation.value, [0, 1], [90, 135])}deg`,
      },
    ],
  }));

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const menuAnimatedStyle = useAnimatedStyle(() => ({
    opacity: animation.value,
    transform: [
      {
        translateY: interpolate(animation.value, [0, 1], [14, 0]),
      },
      {
        scale: interpolate(
          animation.value,
          [0, 1],
          [0.92, 1],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const closeMenu = () => {
    setIsNewMenuOpen(false);
  };

  const toggleMenu = () => {
    setIsNewMenuOpen((prev) => !prev);
  };

  const handleNewAction = (action: MenuActionItem['key']) => {
    closeMenu();

    if (action === 'Create Group') {
      router.push('/(groups)/create');
      return;
    }

    if (action === 'Join Group') {
      router.push('/join');
      return;
    }

    if (action === 'Scan Receipt') {
      router.push('/(receipts)/scan');
      return;
    }

    Alert.alert(
      action,
      `${action} will be available in an upcoming update.`,
    );
  };

  return (
    <View style={styles.root}>
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: ThemeColors.primaryDark,
          tabBarInactiveTintColor: ThemeColors.textPlaceholder,

          tabBarItemStyle: {
            flex: 1,
            minWidth: 0,
          },

          tabBarBackground: () => (
            <View style={styles.tabBarBackgroundWrapper} pointerEvents="none">
              <Svg
                width={width}
                height={svgHeight}
                viewBox={`0 0 ${Math.max(width, 320)} ${svgHeight}`}
                style={{
                  position: 'absolute',
                  top: -BUMP_HEIGHT,
                  left: 0,
                }}
              >
                <Path d={tabBarPath} fill={ThemeColors.surface} />
              </Svg>
            </View>
          ),

          tabBarStyle: {
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
            height: tabBarHeight,
            paddingTop: 8,
            paddingBottom: bottomInset,
          },

          tabBarLabelStyle: {
            fontFamily: FontFamilies.medium,
            fontSize: 11,
            marginTop: 2,
          },

          tabBarIconStyle: {
            marginTop: 0,
          },
        }}
      >
        {/* HOME */}
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ focused, size }) => {
              const isHomeActive = focused || isGroupsListRoute;
              return (
                <Ionicons
                  name={isHomeActive ? 'home' : 'home-outline'}
                  size={size - 1}
                  color={
                    isHomeActive
                      ? ThemeColors.primaryDark
                      : ThemeColors.textPlaceholder
                  }
                />
              );
            },
            tabBarLabel: ({ focused, color }) => {
              const isHomeActive = focused || isGroupsListRoute;
              return (
                <Text
                  style={[
                    styles.homeTabLabel,
                    {
                      color: isHomeActive
                        ? ThemeColors.primaryDark
                        : color,
                    },
                  ]}
                >
                  Home
                </Text>
              );
            },
          }}
        />

        {/* BILLS */}
        <Tabs.Screen
          name="bills"
          options={{
            title: 'Bills',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name={focused ? 'receipt' : 'receipt-outline'}
                size={size - 1}
                color={
                  focused
                    ? ThemeColors.primaryDark
                    : ThemeColors.textPlaceholder
                }
              />
            ),
          }}
        />

        {/* NEW (center label placeholder; interactive FAB is rendered in root overlay for reliable Android touches) */}
        <Tabs.Screen
          name="new"
          options={{
            title: 'New',
            tabBarButton: ({ style, accessibilityLabel, testID }) => (
              <Pressable
                style={[style, styles.newLabelSlot]}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel ?? 'New'}
                accessibilityState={{ expanded: isNewMenuOpen }}
                testID={testID}
                onPress={toggleMenu}
              >
                <Text
                  style={[
                    styles.newLabel,
                    isNewMenuOpen && styles.newLabelActive,
                  ]}
                >
                  New
                </Text>
              </Pressable>
            ),
          }}
        />

        {/* INSIGHT */}
        <Tabs.Screen
          name="insight"
          options={{
            title: 'Insight',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name={focused ? 'bar-chart' : 'bar-chart-outline'}
                size={size - 1}
                color={
                  focused
                    ? ThemeColors.primaryDark
                    : ThemeColors.textPlaceholder
                }
              />
            ),
          }}
        />

        {/* PROFILE */}
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name={focused ? 'person' : 'person-outline'}
                size={size - 1}
                color={
                  focused
                    ? ThemeColors.primaryDark
                    : ThemeColors.textPlaceholder
                }
              />
            ),
          }}
        />

        {/* BL-08: Accessible route inside tabs without taking a tab bar slot (avoid href: null in SDK 58 which redirects hidden tabs) */}
        <Tabs.Screen
          name="groups"
          options={{
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
      </Tabs>

      {/* Tap-outside backdrop when New menu is open */}
      {isNewMenuOpen && (
        <Pressable
          style={styles.backdrop}
          onPress={closeMenu}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        />
      )}

      {/* Popup menu rendered at root level so Android touch events are never clipped */}
      <Animated.View
        pointerEvents={isNewMenuOpen ? 'auto' : 'none'}
        style={[
          styles.menuContainer,
          menuAnimatedStyle,
          {
            bottom: menuBottom,
            width: menuWidth,
          },
        ]}
      >
        {NEW_MENU_ITEMS.map((item, index) => (
          <Pressable
            key={item.key}
            style={({ pressed }) => [
              styles.menuItem,
              index < NEW_MENU_ITEMS.length - 1 && styles.menuItemBorder,
              pressed && styles.menuItemPressed,
            ]}
            onPress={() => handleNewAction(item.key)}
          >
            <Ionicons
              name={item.icon}
              size={18}
              color={ThemeColors.primaryDark}
            />
            <Text style={styles.menuText}>{item.label}</Text>
          </Pressable>
        ))}
      </Animated.View>

      {/* Center floating New (+) button rendered at root level for full Android hit target */}
      <View
        pointerEvents="box-none"
        style={[styles.fabWrapper, { bottom: fabBottom }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isNewMenuOpen ? 'Close quick actions' : 'Open quick actions'}
          accessibilityState={{ expanded: isNewMenuOpen }}
          onPress={toggleMenu}
          hitSlop={6}
        >
          <Animated.View style={[styles.newButton, buttonAnimatedStyle]}>
            <View style={styles.iconContainer}>
              <Animated.View
                style={[styles.horizontalLine, horizontalLineStyle]}
              />
              <Animated.View
                style={[styles.verticalLine, verticalLineStyle]}
              />
            </View>
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabBarBackgroundWrapper: {
    flex: 1,
    overflow: 'visible',
  },
  newLabelSlot: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  newLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    color: ThemeColors.textPlaceholder,
    textAlign: 'center',
  },
  newLabelActive: {
    color: ThemeColors.primaryDark,
  },
  homeTabLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    marginTop: 2,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(23, 45, 66, 0.14)',
    zIndex: 10,
  },
  fabWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  newButton: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: ThemeColors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: ThemeColors.surface,
    elevation: 6,
    shadowColor: ThemeColors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
  },
  iconContainer: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  horizontalLine: {
    position: 'absolute',
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: ThemeColors.textOnPrimary,
  },
  verticalLine: {
    position: 'absolute',
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: ThemeColors.textOnPrimary,
    transform: [{ rotate: '90deg' }],
  },
  menuContainer: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: ThemeColors.surface,
    borderRadius: Radius.xl,
    paddingVertical: 6,
    paddingHorizontal: 8,
    elevation: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    zIndex: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: ThemeColors.divider,
  },
  menuItemPressed: {
    backgroundColor: ThemeColors.primarySoft,
  },
  menuText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    color: ThemeColors.textHeading,
  },
});
