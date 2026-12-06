import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  SharedValue,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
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

const BORDER_WIDTH = 1;
const TRACK_PADDING = 5;

function clampWorklet(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

interface PillPanValues {
  tabWidth: number;
  numTabs: number;
  activeIndex: number;
  isDragging: SharedValue<number>;
  pillLift: SharedValue<number>;
  pillTranslateX: SharedValue<number>;
  pillProgress: SharedValue<number>;
  pillStretch: SharedValue<number>;
  selectTabByIndex: (index: number) => void;
}

/** Builds a horizontal drag/slide gesture for tracking and snapping the tab pill. */
function buildPillPanGesture(values: PillPanValues) {
  const {
    tabWidth,
    numTabs,
    activeIndex,
    isDragging,
    pillLift,
    pillTranslateX,
    pillProgress,
    pillStretch,
    selectTabByIndex,
  } = values;

  return Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-28, 28])
    .shouldCancelWhenOutside(false)
    .onStart((e) => {
      if (tabWidth <= 0 || numTabs <= 1) return;
      isDragging.value = 1;
      pillLift.value = withSpring(1, { damping: 16, stiffness: 260 });

      const maxX = (numTabs - 1) * tabWidth;
      const rawX = e.x - TRACK_PADDING - tabWidth / 2;
      const clampedX = clampWorklet(rawX, 0, maxX);

      pillTranslateX.value = withSpring(clampedX, {
        damping: 20,
        stiffness: 340,
        mass: 0.45,
      });
      pillProgress.value = clampedX / tabWidth;
    })
    .onUpdate((e) => {
      if (tabWidth <= 0 || numTabs <= 1) return;
      const maxX = (numTabs - 1) * tabWidth;
      const rawX = e.x - TRACK_PADDING - tabWidth / 2;

      let nextX = rawX;
      if (rawX < 0) {
        nextX = rawX * 0.22;
      } else if (rawX > maxX) {
        nextX = maxX + (rawX - maxX) * 0.22;
      }

      pillTranslateX.value = nextX;
      pillProgress.value = clampWorklet(nextX / tabWidth, 0, numTabs - 1);
      pillStretch.value = clampWorklet(Math.abs(e.velocityX) / 2600, 0, 0.14);
    })
    .onEnd((e) => {
      if (tabWidth <= 0 || numTabs <= 1) return;
      const maxX = (numTabs - 1) * tabWidth;
      const projectedX = clampWorklet(
        pillTranslateX.value + e.velocityX * 0.08,
        0,
        maxX
      );
      const targetIdx = clampWorklet(Math.round(projectedX / tabWidth), 0, numTabs - 1);
      const snapX = targetIdx * tabWidth;

      isDragging.value = 0;
      pillTranslateX.value = withSpring(snapX, {
        damping: 16,
        stiffness: 210,
        mass: 0.72,
      });
      pillProgress.value = withSpring(targetIdx, {
        damping: 16,
        stiffness: 210,
        mass: 0.72,
      });
      pillStretch.value = withSpring(0, { damping: 14, stiffness: 200 });
      pillLift.value = withSpring(0, { damping: 15, stiffness: 200 });

      scheduleOnRN(selectTabByIndex, targetIdx);
    })
    .onFinalize(() => {
      if (tabWidth <= 0 || isDragging.value === 0) return;
      isDragging.value = 0;
      pillTranslateX.value = withSpring(activeIndex * tabWidth, {
        damping: 17,
        stiffness: 205,
      });
      pillProgress.value = withSpring(activeIndex, {
        damping: 17,
        stiffness: 205,
      });
      pillStretch.value = withSpring(0);
      pillLift.value = withSpring(0);
    });
}

interface TabItemButtonProps {
  index: number;
  label: string;
  activeIconName: keyof typeof Ionicons.glyphMap;
  inactiveIconName: keyof typeof Ionicons.glyphMap;
  isFocused: boolean;
  pillProgress: SharedValue<number>;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
  onLongPress: () => void;
}

/** Tab button whose icon & label smoothly animate and morph as the pill slides across it. */
const TabItemButton: React.FC<TabItemButtonProps> = ({
  index,
  label,
  activeIconName,
  inactiveIconName,
  isFocused,
  pillProgress,
  activeColor,
  inactiveColor,
  onPress,
  onLongPress,
}) => {
  const { animatedStyle: pressAnimStyle, onPressInHandler, onPressOutHandler } = usePressScale(0.9);

  const iconAnimStyle = useAnimatedStyle(() => {
    const proximity = Math.max(0, 1 - Math.abs(pillProgress.value - index));
    return {
      transform: [
        { translateY: proximity * -1.4 },
        { scale: 1 + proximity * 0.14 },
      ],
    };
  });

  const activeIconOpacityStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - Math.abs(pillProgress.value - index)),
  }));

  const inactiveIconOpacityStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, 1 - Math.abs(pillProgress.value - index)),
  }));

  const labelAnimStyle = useAnimatedStyle(() => {
    const proximity = Math.max(0, 1 - Math.abs(pillProgress.value - index));
    return {
      color: interpolateColor(proximity, [0, 1], [inactiveColor, activeColor]),
      opacity: interpolate(proximity, [0, 1], [0.85, 1]),
      transform: [{ translateY: proximity * -0.5 }],
    };
  });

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
        <Animated.View style={[styles.iconStack, iconAnimStyle]}>
          <Animated.View style={inactiveIconOpacityStyle}>
            <Ionicons name={inactiveIconName} size={19} color={inactiveColor} />
          </Animated.View>
          <Animated.View style={[styles.activeIconOverlay, activeIconOpacityStyle]}>
            <Ionicons name={activeIconName} size={19} color={activeColor} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.Text
        adjustsFontSizeToFit
        minimumFontScale={0.82}
        numberOfLines={1}
        style={[
          styles.tabLabel,
          { fontWeight: isFocused ? '700' : '600' },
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
  const pillStretch = useSharedValue(0);
  const pillLift = useSharedValue(0);
  const isDragging = useSharedValue(0);
  const pillProgress = useSharedValue(state?.index ?? 0);

  const routes = useMemo(() => state?.routes || [], [state?.routes]);
  const numTabs = routes.length;
  const activeIndex = typeof state?.index === 'number' ? state.index : 0;
  const tabWidth =
    barWidth > 0 && numTabs > 0
      ? (barWidth - BORDER_WIDTH * 2 - TRACK_PADDING * 2) / numTabs
      : 0;

  useEffect(() => {
    if (tabWidth > 0) {
      const targetX = activeIndex * tabWidth;
      pillTranslateX.value = withSpring(targetX, {
        damping: 17,
        stiffness: 205,
        mass: 0.75,
      });
      pillProgress.value = withSpring(activeIndex, {
        damping: 17,
        stiffness: 205,
        mass: 0.75,
      });
      pillStretch.value = withSequence(
        withTiming(0.08, { duration: 110 }),
        withSpring(0, { damping: 14, stiffness: 220 })
      );
      pillLift.value = withSequence(
        withTiming(1, { duration: 120 }),
        withSpring(0, { damping: 14, stiffness: 200 })
      );
    }
  }, [activeIndex, tabWidth, pillTranslateX, pillProgress, pillStretch, pillLift]);

  const selectTabByIndex = useCallback(
    (index: number) => {
      const route = routes[index];
      if (!route) return;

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

      if (index !== activeIndex && !event?.defaultPrevented) {
        if (typeof navigateToTab === 'function') {
          navigateToTab(route.key);
        } else if (navigation && typeof navigation.navigate === 'function') {
          navigation.navigate(route.name);
        }
      }
    },
    [routes, emitter, navigation, activeIndex, navigateToTab]
  );

  const emitTabLongPress = useCallback(
    (index: number) => {
      const route = routes[index];
      if (!route) return;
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
    },
    [routes, emitter, navigation]
  );

  const panGesture = useMemo(
    () =>
      buildPillPanGesture({
        tabWidth,
        numTabs,
        activeIndex,
        isDragging,
        pillLift,
        pillTranslateX,
        pillProgress,
        pillStretch,
        selectTabByIndex,
      }),
    [
      tabWidth,
      numTabs,
      activeIndex,
      isDragging,
      pillLift,
      pillTranslateX,
      pillProgress,
      pillStretch,
      selectTabByIndex,
    ]
  );

  const slidingPillStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: pillTranslateX.value },
      { scaleX: 1 + pillStretch.value * 0.6 },
      { scaleY: 1 + pillLift.value * 0.03 - pillStretch.value * 0.12 },
    ],
  }));

  const glowHaloStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pillLift.value, [0, 1], [0, 0.35]),
    transform: [
      { translateX: pillTranslateX.value },
      { scaleX: 1.04 + pillStretch.value * 0.5 },
      { scaleY: 1.04 },
    ],
  }));

  const langKey =
    currentLanguage === 'mr' || currentLanguage === 'hi' ? currentLanguage : 'en';

  const getLabel = (route: any) => {
    return TAB_LABELS[langKey]?.[route.name] || route.name;
  };

  const bottomInset = Math.max(
    (insets?.bottom || 0) + (Platform.OS === 'android' ? 8 : 6),
    12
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
      <GestureDetector gesture={panGesture}>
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
              backgroundColor: theme.colors.surface,
              borderColor: theme.isDark
                ? 'rgba(74, 222, 128, 0.22)'
                : theme.colors.border,
            },
          ]}
        >
          {/* Ambient Glow Aura During Active Slide */}
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.glowHalo,
                {
                  width: tabWidth,
                  backgroundColor: theme.isDark
                    ? 'rgba(34, 197, 94, 0.35)'
                    : 'rgba(21, 93, 43, 0.25)',
                },
                glowHaloStyle,
              ]}
            />
          )}

          {/* Sliding Emerald Pill Indicator */}
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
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
            const isFocused = activeIndex === index;
            const iconPair = TAB_ICONS[route.name] || {
              active: 'ellipse',
              inactive: 'ellipse-outline',
            };
            const label = getLabel(route);

            return (
              <TabItemButton
                key={route.key || route.name}
                activeColor="#FFFFFF"
                activeIconName={iconPair.active}
                inactiveColor={theme.colors.tabIconDefault}
                inactiveIconName={iconPair.inactive}
                index={index}
                isFocused={isFocused}
                label={label}
                pillProgress={pillProgress}
                onLongPress={() => emitTabLongPress(index)}
                onPress={() => selectTabByIndex(index)}
              />
            );
          })}
        </View>
      </GestureDetector>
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
    height: 58,
    borderRadius: 29,
    borderWidth: BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TRACK_PADDING,
    ...Platform.select({
      ios: {
        shadowColor: '#0E2914',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  glowHalo: {
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: 23,
  },
  slidingPill: {
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: 23,
    ...Platform.select({
      ios: {
        shadowColor: '#155D2B',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.22,
        shadowRadius: 5,
      },
      android: {
        elevation: 2,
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
    gap: 1.5,
  },
  iconStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIconOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10.5,
    lineHeight: 13,
    letterSpacing: -0.15,
  },
});

export default PillTabBar;
