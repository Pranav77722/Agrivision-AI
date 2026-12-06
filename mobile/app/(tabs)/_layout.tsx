import React, { useLayoutEffect, useMemo } from 'react';
import { Dimensions, View } from 'react-native';
import { Redirect, Tabs, useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { PillTabBar } from '../../src/components/layout/PillTabBar';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/hooks/useTheme';

const TAB_INDEX_BY_NAME: Record<string, number> = {
  index: 0,
  diagnose: 1,
  insights: 2,
  knowledge: 3,
  profile: 4,
};

let lastFocusedTabIndex = 0;

interface TabScreenTransitionProps {
  routeName: string;
  backgroundColor: string;
  slideDistance: number;
  children: React.ReactNode;
}

const TabScreenTransition: React.FC<TabScreenTransitionProps> = ({
  routeName,
  backgroundColor,
  slideDistance,
  children,
}) => {
  const isFocused = useIsFocused();
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);

  useLayoutEffect(() => {
    if (!isFocused) return;

    const nextIndex = TAB_INDEX_BY_NAME[routeName] ?? 0;
    const prevIndex = lastFocusedTabIndex;

    // Only animate when switching between different bottom tabs (skip Stack back returns).
    if (nextIndex === prevIndex) {
      cancelAnimation(translateX);
      cancelAnimation(opacity);
      cancelAnimation(scale);
      translateX.value = 0;
      opacity.value = 1;
      scale.value = 1;
      return;
    }

    const direction = nextIndex > prevIndex ? 1 : -1;
    lastFocusedTabIndex = nextIndex;

    cancelAnimation(translateX);
    cancelAnimation(opacity);
    cancelAnimation(scale);

    translateX.value = direction * slideDistance;
    opacity.value = 0.72;
    scale.value = 0.982;

    const timingCfg = {
      duration: 215,
      easing: Easing.out(Easing.cubic),
    };

    translateX.value = withTiming(0, timingCfg);
    opacity.value = withTiming(1, {
      duration: 185,
      easing: Easing.out(Easing.quad),
    });
    scale.value = withTiming(1, timingCfg);
  }, [isFocused, routeName, slideDistance, translateX, opacity, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }, { scale: scale.value }],
  }));

  return (
    <View style={{ flex: 1, backgroundColor, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1, backgroundColor }, animStyle]}>
        {children}
      </Animated.View>
    </View>
  );
};

export default function TabsLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const theme = useTheme();

  React.useEffect(() => {
    if (!isAuthenticated) {
      lastFocusedTabIndex = 0;
    }
  }, [isAuthenticated]);

  React.useEffect(() => {
    return () => {
      lastFocusedTabIndex = 0;
    };
  }, []);

  const slideDistance = useMemo(() => {
    const winW = Dimensions.get('window').width;
    return Math.min(Math.round(winW * 0.14), 56);
  }, []);

  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      animation: 'none' as const,
      sceneStyle: { backgroundColor: theme.colors.background },
    }),
    [theme.colors.background]
  );

  if (!isLoading && !isAuthenticated) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Tabs
        backBehavior="history"
        screenLayout={({ route, children }) => (
          <TabScreenTransition
            backgroundColor={theme.colors.background}
            routeName={route.name}
            slideDistance={slideDistance}
          >
            {children}
          </TabScreenTransition>
        )}
        tabBar={(props) => <PillTabBar {...props} />}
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
