import React, { useCallback, useMemo } from 'react';
import { Animated, Easing, View, useWindowDimensions } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  Easing as ReanimatedEasing,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { PillTabBar } from '../../src/components/layout/PillTabBar';
import { TAB_ANIM_DURATION_MS } from '../../src/components/common/TabTransition';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/hooks/useTheme';

const TAB_TRANSITION_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const REANIMATED_SWIPE_EASING = ReanimatedEasing.bezier(0.22, 1, 0.36, 1);
const TAB_ROUTE_ORDER = ['index', 'diagnose', 'insights', 'knowledge', 'profile'] as const;

interface TabSwipeGestureArgs {
  tabIndex: number;
  reducedMotion: boolean;
  dragOffset: SharedValue<number>;
  onNavigateTab: (nextIndex: number) => void;
}

/** Builds a horizontal left/right swipe gesture for advancing or returning between tabs. */
function buildTabSwipeGesture({
  tabIndex,
  reducedMotion,
  dragOffset,
  onNavigateTab,
}: TabSwipeGestureArgs) {
  return Gesture.Pan()
    .activeOffsetX([-26, 26])
    .failOffsetY([-16, 16])
    .onUpdate((e) => {
      if (reducedMotion || tabIndex < 0) return;
      const atLeftEdge = tabIndex === 0 && e.translationX > 0;
      const atRightEdge =
        tabIndex === TAB_ROUTE_ORDER.length - 1 && e.translationX < 0;
      const factor = atLeftEdge || atRightEdge ? 0.08 : 0.14;
      const limit = atLeftEdge || atRightEdge ? 12 : 22;
      dragOffset.value = Math.min(
        Math.max(e.translationX * factor, -limit),
        limit
      );
    })
    .onEnd((e) => {
      if (!reducedMotion) {
        dragOffset.value = withTiming(0, {
          duration: TAB_ANIM_DURATION_MS,
          easing: REANIMATED_SWIPE_EASING,
        });
      } else {
        dragOffset.value = 0;
      }

      if (tabIndex < 0) return;
      const absDx = Math.abs(e.translationX);
      const absDy = Math.abs(e.translationY);
      const absVx = Math.abs(e.velocityX);

      const isHorizontalIntent = absDx > absDy * 1.15;
      const passedThreshold = absDx >= 46 || absVx >= 440;
      if (!isHorizontalIntent || !passedThreshold) return;

      // Left swipe moves forward (next tab); right swipe moves back (previous tab).
      const signal = absVx >= 440 ? e.velocityX : e.translationX;
      const delta = signal < 0 ? 1 : -1;
      const nextIndex = tabIndex + delta;
      if (nextIndex >= 0 && nextIndex < TAB_ROUTE_ORDER.length) {
        scheduleOnRN(onNavigateTab, nextIndex);
      }
    })
    .onFinalize(() => {
      if (dragOffset.value !== 0) {
        dragOffset.value = reducedMotion
          ? 0
          : withTiming(0, {
            duration: 180,
            easing: REANIMATED_SWIPE_EASING,
          });
      }
    });
}

interface SwipeableTabSceneProps {
  routeName: string;
  navigation: { navigate?: (name: string) => void };
  reducedMotion: boolean;
  children: React.ReactNode;
}

const SwipeableTabScene: React.FC<SwipeableTabSceneProps> = ({
  routeName,
  navigation,
  reducedMotion,
  children,
}) => {
  const tabIndex = TAB_ROUTE_ORDER.indexOf(
    routeName as (typeof TAB_ROUTE_ORDER)[number]
  );
  const dragOffset = useSharedValue(0);

  const navigateToTabIndex = useCallback(
    (nextIndex: number) => {
      const targetName = TAB_ROUTE_ORDER[nextIndex];
      if (targetName) {
        navigation?.navigate?.(targetName);
      }
    },
    [navigation]
  );

  const swipeGesture = useMemo(
    () =>
      buildTabSwipeGesture({
        tabIndex,
        reducedMotion,
        dragOffset,
        onNavigateTab: navigateToTabIndex,
      }),
    [tabIndex, reducedMotion, dragOffset, navigateToTabIndex]
  );

  const swipeStyle = useAnimatedStyle(() => ({
    flex: 1,
    transform: [{ translateX: dragOffset.value }],
  }));

  return (
    <GestureDetector gesture={swipeGesture}>
      <Reanimated.View style={swipeStyle}>{children}</Reanimated.View>
    </GestureDetector>
  );
};

export default function TabsLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();

  // Responsive subtle slide distance for mobile, tablet, and desktop viewports.
  const slideDistance = Math.min(Math.max(Math.round(windowWidth * 0.045), 14), 28);

  const screenOptions = useMemo(() => {
    if (reducedMotion) {
      return {
        headerShown: false,
        lazy: false,
        animation: 'none' as const,
        sceneStyle: { backgroundColor: 'transparent' },
      };
    }

    return {
      headerShown: false,
      lazy: false,
      animation: 'shift' as const,
      transitionSpec: {
        animation: 'timing' as const,
        config: {
          duration: TAB_ANIM_DURATION_MS,
          easing: TAB_TRANSITION_EASING,
        },
      },
      sceneStyleInterpolator: ({
        current,
      }: {
        current: { progress: Animated.Value };
      }) => ({
        sceneStyle: {
          opacity: current.progress.interpolate({
            inputRange: [-1, -0.55, -0.15, 0, 0.15, 0.55, 1],
            outputRange: [0, 0.88, 0.99, 1, 0.99, 0.88, 0],
            extrapolate: 'clamp',
          }),
          transform: [
            {
              translateX: current.progress.interpolate({
                inputRange: [-1, 0, 1],
                outputRange: [-slideDistance, 0, slideDistance],
                extrapolate: 'clamp',
              }),
            },
          ],
        },
      }),
      sceneStyle: { backgroundColor: 'transparent' },
    };
  }, [reducedMotion, slideDistance]);

  const renderTabBar = useCallback(
    (props: BottomTabBarProps) => <PillTabBar {...props} />,
    []
  );

  const renderScreenLayout = useCallback(
    ({
      route,
      navigation,
      children,
    }: {
      route: { name: string };
      navigation: { navigate?: (name: string) => void };
      children: React.ReactNode;
    }) => (
      <SwipeableTabScene
        navigation={navigation}
        reducedMotion={reducedMotion}
        routeName={route.name}
      >
        {children}
      </SwipeableTabScene>
    ),
    [reducedMotion]
  );

  if (!isLoading && !isAuthenticated) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Tabs
        backBehavior="history"
        detachInactiveScreens={false}
        screenLayout={renderScreenLayout}
        tabBar={renderTabBar}
        screenOptions={screenOptions}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
          }}
        />
        <Tabs.Screen
          name="diagnose"
          options={{
            title: 'Diagnose',
          }}
        />
        <Tabs.Screen
          name="insights"
          options={{
            title: 'Insights',
          }}
        />
        <Tabs.Screen
          name="knowledge"
          options={{
            title: 'Knowledge',
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
          }}
        />
      </Tabs>
    </View>
  );
}
