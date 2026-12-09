import React, { useEffect } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import { useTheme } from '../../hooks/useTheme';
import { usePressScale } from '../../hooks/usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface KisanAssistantFabProps {
  onPress: () => void;
}

const FAB_LABELS: Record<'en' | 'mr' | 'hi', { title: string; subtitle: string }> = {
  en: { title: 'Kisan Advisor', subtitle: 'AI Sahayak' },
  mr: { title: 'किसान सहाय्यक', subtitle: '२४×७ सल्ला' },
  hi: { title: 'किसान सहायक', subtitle: '२४×७ सलाह' },
};

/**
 * Floating bottom-right Kisan AI / Sahayak button for the Home screen with smooth
 * ambient levitation, breathing emerald halo, and tactile launch animation.
 */
export const KisanAssistantFab: React.FC<KisanAssistantFabProps> = ({ onPress }) => {
  const theme = useTheme();
  const { t } = useTranslation('assistant');
  const { currentLanguage } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const floatY = useSharedValue(0);
  const pulse = useSharedValue(0);
  const launchScale = useSharedValue(1);
  const { animatedStyle: pressStyle, onPressInHandler, onPressOutHandler } =
    usePressScale(0.93);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(floatY);
      cancelAnimation(pulse);
      floatY.set(0);
      pulse.set(0);
      return;
    }

    floatY.set(
      withRepeat(
        withSequence(
          withTiming(-5, { duration: 1750, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 1750, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );

    pulse.set(
      withRepeat(
        withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }),
        -1,
        false
      )
    );

    return () => {
      cancelAnimation(floatY);
      cancelAnimation(pulse);
    };
  }, [reducedMotion, floatY, pulse]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { scale: launchScale.value },
    ],
  }));

  const haloStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return { opacity: 0 };
    }
    return {
      opacity: interpolate(pulse.value, [0, 0.25, 1], [0.34, 0.24, 0]),
      transform: [{ scale: interpolate(pulse.value, [0, 1], [0.98, 1.18]) }],
    };
  });

  const handlePress = () => {
    if (!reducedMotion) {
      launchScale.set(
        withSequence(
          withTiming(0.94, { duration: 65, easing: Easing.out(Easing.quad) }),
          withSpring(1.04, { damping: 14, stiffness: 320 }),
          withSpring(1, { damping: 16, stiffness: 280 })
        )
      );
    }
    onPress();
  };

  const langKey =
    currentLanguage === 'mr' || currentLanguage === 'hi' ? currentLanguage : 'en';
  const copy = FAB_LABELS[langKey];

  const tabBarBottom = Math.max(
    (insets?.bottom || 0) + (Platform.OS === 'android' ? 8 : 6),
    12
  );
  const fabBottom = tabBarBottom + 58 + 14;
  const fabRight =
    windowWidth > 588
      ? Math.max(16, Math.round((windowWidth - 560) / 2))
      : 16;

  const pillBg = theme.isDark ? '#15803D' : '#14532D';
  const pillBorder = theme.isDark
    ? 'rgba(74, 222, 128, 0.52)'
    : 'rgba(34, 197, 94, 0.42)';
  const avatarBg = theme.isDark ? '#0D4A26' : '#1E6B3C';
  const haloColor = theme.isDark
    ? 'rgba(74, 222, 128, 0.35)'
    : 'rgba(22, 163, 74, 0.32)';

  return (
    <View
      pointerEvents="box-none"
      style={[styles.anchor, { bottom: fabBottom, right: fabRight }]}
    >
      <Animated.View style={[styles.floatWrap, floatStyle]}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.haloPill,
            { backgroundColor: haloColor },
            haloStyle,
          ]}
        />
        <AnimatedPressable
          accessibilityHint="Opens Kisan AI agricultural chat advisor"
          accessibilityLabel={t('title')}
          accessibilityRole="button"
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[
            styles.fabPill,
            {
              backgroundColor: pillBg,
              borderColor: pillBorder,
            },
            pressStyle,
          ]}
          onPress={handlePress}
          onPressIn={onPressInHandler}
          onPressOut={onPressOutHandler}
        >
          <View style={[styles.avatarBadge, { backgroundColor: avatarBg }]}>
            <Ionicons color="#FBBF24" name="sparkles" size={17} />
            <View
              style={[
                styles.onlineDot,
                { borderColor: pillBg },
              ]}
            />
          </View>

          <View style={styles.labelCol}>
            <Text numberOfLines={1} style={styles.titleText}>
              {copy.title}
            </Text>
            <Text numberOfLines={1} style={styles.subText}>
              {copy.subtitle}
            </Text>
          </View>

          <Ionicons
            color="rgba(255, 255, 255, 0.9)"
            name="chatbubble-ellipses"
            size={15}
            style={styles.trailingIcon}
          />
        </AnimatedPressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    zIndex: 90,
  },
  floatWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloPill: {
    position: 'absolute',
    top: -4,
    bottom: -4,
    left: -5,
    right: -5,
    borderRadius: 999,
  },
  fabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 25,
    borderWidth: 1.2,
    paddingLeft: 8,
    paddingRight: 13,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#0B3B1E',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  avatarBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    top: 1,
    right: 1,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#4ADE80',
    borderWidth: 1.5,
  },
  labelCol: {
    justifyContent: 'center',
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: -0.15,
    lineHeight: 15,
  },
  subText: {
    color: '#DCFCE7',
    fontSize: 10,
    fontWeight: '600',
    lineHeight: 12,
  },
  trailingIcon: {
    marginLeft: 1,
  },
});

export default KisanAssistantFab;
