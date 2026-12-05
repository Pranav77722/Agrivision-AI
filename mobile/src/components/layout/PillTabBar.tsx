import React, { useEffect, useState } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../hooks/useLanguage';
import { useTheme } from '../../hooks/useTheme';
import { usePressScale } from '../../hooks/usePressScale';

export interface PillTabBarProps {
  state: any;
  descriptors: any;
  emitter?: any;
  navigateToTab?: (routeKey: string) => void;
  navigation?: any;
  insets: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
}

const TAB_ICONS: Record<
  string,
  { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }
> = {
  index: { active: 'home', inactive: 'home-outline' },
  diagnose: { active: 'scan', inactive: 'scan-outline' },
  insights: { active: 'stats-chart', inactive: 'stats-chart-outline' },
  knowledge: { active: 'book', inactive: 'book-outline' },
  profile: { active: 'person', inactive: 'person-outline' },
};

const TAB_LABELS: Record<'en' | 'mr' | 'hi', Record<string, string>> = {
  en: {
    index: 'Home',
    diagnose: 'Scan',
    insights: 'Insights',
    knowledge: 'Guides',
    profile: 'Profile',
  },
  mr: {
    index: 'होम',
    diagnose: 'निदान',
    insights: 'माहिती',
    knowledge: 'ज्ञान',
    profile: 'प्रोफाइल',
  },
  hi: {
    index: 'होम',
    diagnose: 'जांच',
    insights: 'डेटा',
    knowledge: 'ज्ञान',
    profile: 'प्रोफाइल',
  },
};

const TRACK_PADDING = 5;

interface TabItemButtonProps {
  label: string;
  iconName: keyof typeof Ionicons.glyphMap;
  isFocused: boolean;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
  onLongPress: () => void;
}

const TabItemButton: React.FC<TabItemButtonProps> = ({
  label,
  iconName,
  isFocused,
  activeColor,
  inactiveColor,
  onPress,
  onLongPress,
}) => {
  const focusProgress = useSharedValue(isFocused ? 1 : 0);
  const { animatedStyle: pressAnimStyle, onPressInHandler, onPressOutHandler } = usePressScale(0.9);

  useEffect(() => {
    focusProgress.value = withSpring(isFocused ? 1 : 0, {
      damping: 18,
      stiffness: 220,
      mass: 0.75,
    });
  }, [isFocused, focusProgress]);

  const iconAnimStyle = useAnimatedStyle(() => {
    const scale = 1 + focusProgress.value * 0.1;
    const translateY = focusProgress.value * -1.5;
    return {
      transform: [{ translateY }, { scale }],
    };
  });

  const labelAnimStyle = useAnimatedStyle(() => ({
    opacity: withTiming(isFocused ? 1 : 0.85, { duration: 150 }),
    transform: [{ translateY: focusProgress.value * -0.5 }],
  }));

  const itemColor = isFocused ? activeColor : inactiveColor;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={`${label}, tab`}
      style={styles.tabItem}
      onLongPress={onLongPress}
      onPress={onPress}
      onPressIn={onPressInHandler}
      onPressOut={onPressOutHandler}
    >
      <Animated.View style={pressAnimStyle}>
        <Animated.View style={iconAnimStyle}>
          <Ionicons name={iconName} size={20} color={itemColor} />
        </Animated.View>
      </Animated.View>
      <Animated.Text
        adjustsFontSizeToFit
        minimumFontScale={0.82}
        numberOfLines={1}
        style={[
          styles.tabLabel,
          {
            color: itemColor,
            fontWeight: isFocused ? '700' : '600',
          },
          labelAnimStyle,
        ]}
      >
        {label}
      </Animated.Text>
    </Pressable>
  );
};

export const PillTabBar: React.FC<PillTabBarProps> = ({
  state,
  emitter,
  navigateToTab,
  navigation,
  insets,
}) => {
  const theme = useTheme();
  const { currentLanguage } = useLanguage();
  const [barWidth, setBarWidth] = useState(0);
  const pillTranslateX = useSharedValue(0);

  const routes = state?.routes || [];
  const numTabs = routes.length;
  const tabWidth =
    barWidth > 0 && numTabs > 0 ? (barWidth - TRACK_PADDING * 2) / numTabs : 0;

  useEffect(() => {
    if (tabWidth > 0 && state?.index !== undefined) {
      pillTranslateX.value = withSpring(state.index * tabWidth, {
        damping: 20,
        stiffness: 210,
        mass: 0.78,
      });
    }
  }, [state?.index, tabWidth, pillTranslateX]);

  const slidingPillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillTranslateX.value }],
  }));

  const langKey =
    currentLanguage === 'mr' || currentLanguage === 'hi' ? currentLanguage : 'en';

  const getLabel = (route: any) => {
    return TAB_LABELS[langKey]?.[route.name] || route.name;
  };

  const bottomInset = Math.max(
    (insets?.bottom || 0) + (Platform.OS === 'android' ? 10 : 6),
    14
  );

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outerContainer,
        {
          bottom: bottomInset,
        },
      ]}
    >
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - barWidth) > 0.5) {
            setBarWidth(w);
          }
        }}
        style={[
          styles.pillContainer,
          {
            backgroundColor: theme.isDark
              ? 'rgba(18, 32, 25, 0.96)'
              : 'rgba(255, 255, 255, 0.97)',
            borderColor: theme.isDark
              ? 'rgba(74, 222, 128, 0.2)'
              : 'rgba(27, 94, 32, 0.14)',
          },
        ]}
      >
        {/* Sliding Emerald Pill Indicator */}
        {tabWidth > 0 && (
          <Animated.View
            style={[
              styles.slidingPill,
              {
                width: tabWidth,
                backgroundColor: theme.colors.primary,
              },
              slidingPillStyle,
            ]}
          />
        )}

        {/* Tab Items */}
        {routes.map((route: any, index: number) => {
          const isFocused = state.index === index;
          const iconPair = TAB_ICONS[route.name] || {
            active: 'ellipse',
            inactive: 'ellipse-outline',
          };
          const iconName = isFocused ? iconPair.active : iconPair.inactive;
          const label = getLabel(route);

          const onPress = () => {
            let event = { defaultPrevented: false };
            if (emitter?.emit) {
              event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
            } else if (navigation?.emit) {
              event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
            }

            if (!isFocused && !event?.defaultPrevented) {
              if (typeof navigateToTab === 'function') {
                navigateToTab(route.key);
              } else if (navigation && typeof navigation.navigate === 'function') {
                navigation.navigate(route.name);
              }
            }
          };

          const onLongPress = () => {
            if (emitter?.emit) {
              emitter.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            } else if (navigation?.emit) {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            }
          };

          return (
            <TabItemButton
              key={route.key || route.name}
              activeColor="#FFFFFF"
              iconName={iconName}
              inactiveColor={theme.colors.tabIconDefault}
              isFocused={isFocused}
              label={label}
              onLongPress={onLongPress}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 999,
  },
  pillContainer: {
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TRACK_PADDING,
    ...Platform.select({
      ios: {
        shadowColor: '#0E2914',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.16,
        shadowRadius: 20,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  slidingPill: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: TRACK_PADDING,
    borderRadius: 27,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    ...Platform.select({
      ios: {
        shadowColor: '#1B5E20',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.32,
        shadowRadius: 8,
      },
      android: {
        elevation: 5,
      },
    }),
  },
  tabItem: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
    paddingHorizontal: 2,
    gap: 2,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: -0.15,
  },
});

export default PillTabBar;
