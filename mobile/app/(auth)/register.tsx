import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Keyboard,
  KeyboardAvoidingView,
  KeyboardEvent,
  Platform,
  ScrollView,
  Pressable,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch, Controller, FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Card } from '../../src/components/ui/Card';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { LanguageSelector } from '../../src/components/common/LanguageSelector';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import { registerSchema, RegisterFormData } from '../../src/utils/validators';
import { useAuthStore } from '../../src/store/authStore';
import { authService } from '../../src/services/authService';
import { useTheme } from '../../src/hooks/useTheme';
import { usePressScale } from '../../src/hooks/usePressScale';
import { AppTheme } from '../../src/theme';

const TOTAL_STEPS = 3;

const CROP_OPTIONS = [
  'Tomato',
  'Soybean',
  'Onion',
  'Wheat',
  'Sugarcane',
  'Cotton',
  'Pomegranate',
  'Maize',
] as const;

type StepMeta = {
  icon: keyof typeof Ionicons.glyphMap;
  shortKey: string;
  titleKey: string;
  descKey: string;
};

const STEP_META: readonly StepMeta[] = [
  {
    icon: 'person-outline',
    shortKey: 'onboarding:stepPersonalShort',
    titleKey: 'onboarding:cardPersonalTitle',
    descKey: 'onboarding:cardPersonalDesc',
  },
  {
    icon: 'leaf-outline',
    shortKey: 'onboarding:stepFarmShort',
    titleKey: 'onboarding:cardFarmTitle',
    descKey: 'onboarding:cardFarmDesc',
  },
  {
    icon: 'shield-checkmark-outline',
    shortKey: 'onboarding:stepSecurityShort',
    titleKey: 'onboarding:cardSecurityTitle',
    descKey: 'onboarding:cardSecurityDesc',
  },
];

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as {
      message?: string;
      response?: { data?: { detail?: string } };
    };
    if (maybeErr.message) return maybeErr.message;
    if (maybeErr.response?.data?.detail) return maybeErr.response.data.detail;
  }
  return fallback;
}

interface StepNodeProps {
  index: number;
  label: string;
  isActive: boolean;
  isCompleted: boolean;
  canJump: boolean;
  theme: AppTheme;
  onPress: () => void;
}

/** Animated step indicator node allowing users to jump back to previous cards. */
const StepNode: React.FC<StepNodeProps> = ({
  index,
  label,
  isActive,
  isCompleted,
  canJump,
  theme,
  onPress,
}) => {
  const { animatedStyle: pressStyle, onPressInHandler, onPressOutHandler } = usePressScale(
    0.92,
    !canJump
  );
  const activeScale = useSharedValue(isActive ? 1.06 : 1);

  useEffect(() => {
    activeScale.value = withSpring(isActive ? 1.06 : 1, {
      damping: 16,
      stiffness: 240,
    });
  }, [isActive, activeScale]);

  const badgeAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: activeScale.value }],
  }));

  const circleBg = isCompleted || isActive ? theme.colors.primary : theme.colors.surface;
  const circleBorder =
    isCompleted || isActive ? theme.colors.primary : theme.colors.border;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!canJump}
      style={styles.stepNodeWrapper}
      onPress={onPress}
      onPressIn={onPressInHandler}
      onPressOut={onPressOutHandler}
    >
      <Animated.View style={[styles.stepNodeInner, pressStyle]}>
        <Animated.View
          style={[
            styles.stepCircle,
            {
              backgroundColor: circleBg,
              borderColor: circleBorder,
            },
            isActive && {
              shadowColor: theme.colors.primary,
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.28,
              shadowRadius: 6,
              elevation: 3,
            },
            badgeAnimStyle,
          ]}
        >
          {isCompleted && !isActive ? (
            <Ionicons name="checkmark" size={16} color={theme.colors.white} />
          ) : (
            <Text
              style={[
                styles.stepNumber,
                {
                  color:
                    isActive || isCompleted
                      ? theme.colors.white
                      : theme.colors.textSecondary,
                },
              ]}
            >
              {index + 1}
            </Text>
          )}
        </Animated.View>
        <Text
          numberOfLines={1}
          style={[
            styles.stepNodeLabel,
            {
              color: isActive
                ? theme.colors.primary
                : isCompleted
                  ? theme.colors.textPrimary
                  : theme.colors.textMuted,
              fontWeight: isActive ? '700' : '600',
            },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
};

interface CropChipProps {
  crop: string;
  selected: boolean;
  theme: AppTheme;
  onPress: () => void;
}

/** Selectable crop chip with tactile spring scale feedback. */
const CropChip: React.FC<CropChipProps> = ({ crop, selected, theme, onPress }) => {
  const { animatedStyle, onPressInHandler, onPressOutHandler } = usePressScale(0.93);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={onPressInHandler}
      onPressOut={onPressOutHandler}
    >
      <Animated.View
        style={[
          styles.cropChip,
          {
            backgroundColor: selected
              ? theme.colors.primaryLight
              : theme.colors.surfaceElevated,
            borderColor: selected ? theme.colors.primary : theme.colors.border,
          },
          animatedStyle,
        ]}
      >
        <Ionicons
          name={selected ? 'checkmark-circle' : 'add-circle-outline'}
          size={15}
          color={selected ? theme.colors.primary : theme.colors.textMuted}
        />
        <Text
          style={[
            styles.cropChipText,
            {
              color: selected ? theme.colors.primary : theme.colors.textSecondary,
              fontWeight: selected ? '700' : '500',
            },
          ]}
        >
          {crop}
        </Text>
      </Animated.View>
    </Pressable>
  );
};

interface PreviousInfoBannerProps {
  fullName: string;
  phoneNumber: string;
  email?: string;
  theme: AppTheme;
  title: string;
  editLabel: string;
  onEdit: () => void;
}

/** Expandable banner on Step 2 allowing users to inspect or jump back to Step 1 data. */
const PreviousInfoBanner: React.FC<PreviousInfoBannerProps> = ({
  fullName,
  phoneNumber,
  email,
  theme,
  title,
  editLabel,
  onEdit,
}) => {
  const [expanded, setExpanded] = useState(true);
  const chevronDeg = useSharedValue(180);

  useEffect(() => {
    chevronDeg.value = withTiming(expanded ? 180 : 0, {
      duration: 200,
      easing: Easing.out(Easing.cubic),
    });
  }, [expanded, chevronDeg]);

  const chevronAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronDeg.value}deg` }],
  }));

  return (
    <View
      style={[
        styles.prevBanner,
        {
          backgroundColor: theme.colors.surfaceElevated,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <View style={styles.prevBannerHeader}>
        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.75}
          style={styles.prevBannerToggle}
          onPress={() => setExpanded((prev) => !prev)}
        >
          <View
            style={[
              styles.prevIconCircle,
              { backgroundColor: theme.colors.primaryLight },
            ]}
          >
            <Ionicons name="person" size={14} color={theme.colors.primary} />
          </View>
          <View style={styles.prevBannerTitleCol}>
            <Text style={[styles.prevBannerTitle, { color: theme.colors.textPrimary }]}>
              {title}
            </Text>
            {!expanded && (
              <Text
                numberOfLines={1}
                style={[styles.prevBannerPreview, { color: theme.colors.textSecondary }]}
              >
                {fullName || '—'} · {phoneNumber || '—'}
              </Text>
            )}
          </View>
          <Animated.View style={chevronAnimStyle}>
            <Ionicons name="chevron-down" size={18} color={theme.colors.textSecondary} />
          </Animated.View>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.75}
          style={[styles.editPill, { backgroundColor: theme.colors.primaryLight }]}
          onPress={onEdit}
        >
          <Ionicons name="create-outline" size={13} color={theme.colors.primary} />
          <Text style={[styles.editPillText, { color: theme.colors.primary }]}>
            {editLabel}
          </Text>
        </TouchableOpacity>
      </View>

      {expanded && (
        <View style={[styles.prevBannerBody, { borderTopColor: theme.colors.border }]}>
          <View style={styles.prevInfoChipsRow}>
            <View style={[styles.prevDataPill, { backgroundColor: theme.colors.surface }]}>
              <Ionicons name="person-outline" size={13} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={[styles.prevDataText, { color: theme.colors.textPrimary }]}
              >
                {fullName}
              </Text>
            </View>
            <View style={[styles.prevDataPill, { backgroundColor: theme.colors.surface }]}>
              <Ionicons name="call-outline" size={13} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={[styles.prevDataText, { color: theme.colors.textPrimary }]}
              >
                {phoneNumber}
              </Text>
            </View>
            {Boolean(email?.trim()) && (
              <View style={[styles.prevDataPill, { backgroundColor: theme.colors.surface }]}>
                <Ionicons name="mail-outline" size={13} color={theme.colors.primary} />
                <Text
                  numberOfLines={1}
                  style={[styles.prevDataText, { color: theme.colors.textSecondary }]}
                >
                  {email?.trim()}
                </Text>
              </View>
            )}
          </View>
        </View>
      )}
    </View>
  );
};

interface ReviewSummarySectionProps {
  values: Partial<RegisterFormData>;
  acres: string;
  selectedCrops: string[];
  theme: AppTheme;
  personalTitle: string;
  farmTitle: string;
  editLabel: string;
  onJumpToStep: (targetStep: number) => void;
}

/** Summary section inside Card 3 showing all previously entered details with quick Edit links. */
const ReviewSummarySection: React.FC<ReviewSummarySectionProps> = ({
  values,
  acres,
  selectedCrops,
  theme,
  personalTitle,
  farmTitle,
  editLabel,
  onJumpToStep,
}) => {
  return (
    <View style={styles.reviewStack}>
      <View
        style={[
          styles.reviewTile,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.reviewTileHeader}>
          <View style={styles.reviewTitleRow}>
            <Ionicons name="person-circle-outline" size={18} color={theme.colors.primary} />
            <Text style={[styles.reviewTileTitle, { color: theme.colors.textPrimary }]}>
              {personalTitle}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.editPill, { backgroundColor: theme.colors.primaryLight }]}
            onPress={() => onJumpToStep(0)}
          >
            <Ionicons name="create-outline" size={13} color={theme.colors.primary} />
            <Text style={[styles.editPillText, { color: theme.colors.primary }]}>
              {editLabel}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.reviewPrimaryLine, { color: theme.colors.textPrimary }]}>
          {values.fullName || '—'}
        </Text>
        <Text style={[styles.reviewSecondaryLine, { color: theme.colors.textSecondary }]}>
          {values.phoneNumber || '—'}
          {values.email?.trim() ? `  •  ${values.email.trim()}` : ''}
        </Text>
      </View>

      <View
        style={[
          styles.reviewTile,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.reviewTileHeader}>
          <View style={styles.reviewTitleRow}>
            <Ionicons name="leaf-outline" size={17} color={theme.colors.primary} />
            <Text style={[styles.reviewTileTitle, { color: theme.colors.textPrimary }]}>
              {farmTitle}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.editPill, { backgroundColor: theme.colors.primaryLight }]}
            onPress={() => onJumpToStep(1)}
          >
            <Ionicons name="create-outline" size={13} color={theme.colors.primary} />
            <Text style={[styles.editPillText, { color: theme.colors.primary }]}>
              {editLabel}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.reviewPrimaryLine, { color: theme.colors.textPrimary }]}>
          {[values.village, values.district, values.state].filter(Boolean).join(', ')}
        </Text>
        <View style={styles.reviewMetaRow}>
          <View style={[styles.reviewMiniBadge, { backgroundColor: theme.colors.harvestLight }]}>
            <Ionicons name="analytics-outline" size={12} color={theme.colors.harvest} />
            <Text style={[styles.reviewMiniBadgeText, { color: theme.colors.harvest }]}>
              {acres || '5'} Acres
            </Text>
          </View>
          {selectedCrops.map((crop) => (
            <View
              key={crop}
              style={[styles.reviewMiniBadge, { backgroundColor: theme.colors.primaryLight }]}
            >
              <Text style={[styles.reviewMiniBadgeText, { color: theme.colors.primary }]}>
                {crop}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

export default function RegisterScreen() {
  const { t } = useTranslation(['onboarding', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollContainerRef = useRef<React.ComponentRef<typeof View>>(null);
  const closedHeightRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const visibleBottomRef = useRef<number | null>(null);
  const keyboardOpenRef = useRef(false);
  const pendingScrollTargetRef = useRef<number | null>(null);
  const keyboardMeasureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const registerToStore = useAuthStore((s) => s.register);

  const [stepState, setStepState] = useState<{ step: number; dir: 1 | -1 }>({
    step: 0,
    dir: 1,
  });
  const [maxVisitedStep, setMaxVisitedStep] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [acresError, setAcresError] = useState<string | null>(null);
  const [acres, setAcres] = useState('5');
  const [selectedCrops, setSelectedCrops] = useState<string[]>(['Tomato', 'Soybean']);

  const currentStep = stepState.step;
  const stepDirection = stepState.dir;

  const {
    control,
    handleSubmit,
    trigger,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    shouldUnregister: false,
    mode: 'onTouched',
    defaultValues: {
      fullName: '',
      phoneNumber: '',
      email: '',
      password: '',
      confirmPassword: '',
      village: 'Gunjalwadi',
      district: 'Sangamner, Ahilyanagar',
      state: 'Maharashtra',
    },
  });

  const watchedValues = useWatch({ control });

  // Reanimated shared values for card transitions, validation shake, deck depth, and progress bar
  const cardTranslateX = useSharedValue(0);
  const cardOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.96);
  const shakeX = useSharedValue(0);
  const progressRatio = useSharedValue(1 / TOTAL_STEPS);
  const deckRemaining = useSharedValue(TOTAL_STEPS - 1);

  useEffect(() => {
    cardTranslateX.value = stepDirection * 42;
    cardOpacity.value = 0.2;
    cardScale.value = 0.965;

    cardTranslateX.value = withSpring(0, {
      damping: 20,
      stiffness: 220,
      mass: 0.82,
    });
    cardOpacity.value = withTiming(1, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
    cardScale.value = withSpring(1, {
      damping: 18,
      stiffness: 230,
      mass: 0.85,
    });

    progressRatio.value = withSpring((currentStep + 1) / TOTAL_STEPS, {
      damping: 18,
      stiffness: 180,
    });
    deckRemaining.value = withSpring(TOTAL_STEPS - 1 - currentStep, {
      damping: 18,
      stiffness: 200,
    });

    scrollRef.current?.scrollTo({ y: 0, animated: true });
    scrollOffsetRef.current = 0;
    pendingScrollTargetRef.current = null;
  }, [
    currentStep,
    stepDirection,
    cardTranslateX,
    cardOpacity,
    cardScale,
    progressRatio,
    deckRemaining,
  ]);

  const scrollFocusedInputIntoView = useCallback((visibleBottomY: number) => {
    const focused = TextInput.State.currentlyFocusedInput();
    if (!focused || typeof focused.measureInWindow !== 'function') return;

    focused.measureInWindow((_x, y, _w, h) => {
      if (!Number.isFinite(y) || !Number.isFinite(h) || h <= 0) return;
      const inputBottom = y + h;
      const safeBottom = visibleBottomY - 48;
      if (inputBottom > safeBottom) {
        const targetY = Math.max(0, scrollOffsetRef.current + (inputBottom - safeBottom));
        pendingScrollTargetRef.current = targetY;
        scrollRef.current?.scrollTo({ y: targetY, animated: true });
      }
    });
  }, []);

  const scheduleFocusScroll = useCallback(
    (visibleBottomY: number, delayMs = 80) => {
      if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
      focusScrollTimerRef.current = setTimeout(() => {
        scrollFocusedInputIntoView(visibleBottomY);
      }, delayMs);
    },
    [scrollFocusedInputIntoView]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onKeyboardShow = (event: KeyboardEvent) => {
      keyboardOpenRef.current = true;
      const kbHeight = event.endCoordinates.height;

      if (keyboardMeasureTimerRef.current) clearTimeout(keyboardMeasureTimerRef.current);
      keyboardMeasureTimerRef.current = setTimeout(() => {
        if (!scrollContainerRef.current) {
          if (Platform.OS === 'android') {
            setKeyboardOverlap(kbHeight + 24);
          }
          visibleBottomRef.current = event.endCoordinates.screenY;
          scheduleFocusScroll(event.endCoordinates.screenY, 80);
          return;
        }

        scrollContainerRef.current.measureInWindow((_cx, cy, _cw, ch) => {
          const closedH = closedHeightRef.current > 0 ? closedHeightRef.current : ch;
          const resizedByOs = Math.max(0, closedH - ch);
          const remainingCover =
            Platform.OS === 'android' ? Math.max(0, kbHeight - resizedByOs) : 0;
          const visibleBottom = cy + ch - remainingCover;

          visibleBottomRef.current = visibleBottom;
          setKeyboardOverlap(remainingCover > 8 ? remainingCover + 24 : 0);
          scheduleFocusScroll(visibleBottom, 90);
        });
      }, 45);
    };

    const onKeyboardHide = () => {
      keyboardOpenRef.current = false;
      visibleBottomRef.current = null;
      pendingScrollTargetRef.current = null;
      if (keyboardMeasureTimerRef.current) clearTimeout(keyboardMeasureTimerRef.current);
      if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
      setKeyboardOverlap(0);
    };

    const showSub = Keyboard.addListener(showEvent, onKeyboardShow);
    const hideSub = Keyboard.addListener(hideEvent, onKeyboardHide);

    return () => {
      showSub.remove();
      hideSub.remove();
      if (keyboardMeasureTimerRef.current) clearTimeout(keyboardMeasureTimerRef.current);
      if (focusScrollTimerRef.current) clearTimeout(focusScrollTimerRef.current);
    };
  }, [scheduleFocusScroll]);

  const handleInputFocus = useCallback(() => {
    if (visibleBottomRef.current !== null) {
      scheduleFocusScroll(visibleBottomRef.current, 90);
    }
  }, [scheduleFocusScroll]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [
      { translateX: cardTranslateX.value + shakeX.value },
      { scale: cardScale.value },
    ],
  }));

  const progressFillStyle = useAnimatedStyle(() => ({
    width: Math.max(0, trackWidth * progressRatio.value),
  }));

  const deckBackOneStyle = useAnimatedStyle(() => ({
    opacity: interpolate(deckRemaining.value, [0, 1, 2], [0, 0.72, 0.85]),
    transform: [
      { translateY: interpolate(deckRemaining.value, [0, 1, 2], [0, 8, 8]) },
      { scaleX: interpolate(deckRemaining.value, [0, 1, 2], [1, 0.96, 0.96]) },
    ],
  }));

  const deckBackTwoStyle = useAnimatedStyle(() => ({
    opacity: interpolate(deckRemaining.value, [0, 1, 2], [0, 0, 0.5]),
    transform: [
      { translateY: interpolate(deckRemaining.value, [0, 1, 2], [0, 8, 15]) },
      { scaleX: interpolate(deckRemaining.value, [0, 1, 2], [0.96, 0.96, 0.92]) },
    ],
  }));

  const triggerCardShake = () => {
    shakeX.value = withSequence(
      withTiming(-7, { duration: 48 }),
      withTiming(7, { duration: 48 }),
      withTiming(-5, { duration: 44 }),
      withTiming(5, { duration: 44 }),
      withTiming(0, { duration: 44 })
    );
  };

  const toggleCrop = (crop: string) => {
    setSelectedCrops((prev) =>
      prev.includes(crop)
        ? prev.length > 1
          ? prev.filter((item) => item !== crop)
          : prev
        : [...prev, crop]
    );
  };

  const jumpToStep = (targetStep: number) => {
    if (targetStep < 0 || targetStep >= TOTAL_STEPS || targetStep === currentStep) return;
    setErrorMsg(null);
    setStepState({
      step: targetStep,
      dir: targetStep > currentStep ? 1 : -1,
    });
  };

  const validateAcres = (): boolean => {
    const parsed = parseFloat(acres);
    if (Number.isNaN(parsed) || parsed < 0.1 || parsed > 1000) {
      setAcresError(t('onboarding:farmAreaError'));
      return false;
    }
    setAcresError(null);
    return true;
  };

  const handleNextStep = async () => {
    setErrorMsg(null);
    if (currentStep === 0) {
      const ok = await trigger(['fullName', 'phoneNumber', 'email']);
      if (!ok) {
        triggerCardShake();
        return;
      }
      setMaxVisitedStep((prev) => Math.max(prev, 1));
      setStepState({ step: 1, dir: 1 });
      return;
    }

    if (currentStep === 1) {
      const fieldsOk = await trigger(['village', 'district', 'state']);
      const acresOk = validateAcres();
      if (!fieldsOk || !acresOk) {
        triggerCardShake();
        return;
      }
      setMaxVisitedStep((prev) => Math.max(prev, 2));
      setStepState({ step: 2, dir: 1 });
    }
  };

  const handleBackPress = () => {
    setErrorMsg(null);
    if (currentStep > 0) {
      setStepState({ step: currentStep - 1, dir: -1 });
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/welcome');
    }
  };

  const onSubmit = async (data: RegisterFormData) => {
    const parsedAcres = parseFloat(acres);
    if (Number.isNaN(parsedAcres) || parsedAcres < 0.1 || parsedAcres > 1000) {
      setAcresError(t('onboarding:farmAreaError'));
      jumpToStep(1);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await authService.register({
        fullName: data.fullName.trim(),
        phoneNumber: data.phoneNumber.trim(),
        email: data.email?.trim() || undefined,
        password: data.password,
        village: data.village.trim() || 'Gunjalwadi',
        district: data.district.trim() || 'Sangamner, Ahilyanagar',
        state: data.state.trim() || 'Maharashtra',
        totalAcres: parsedAcres,
        primaryCrops: selectedCrops,
      });
      await registerToStore(response.accessToken, response.refreshToken, response.user);
      router.replace('/(tabs)');
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, t('common:networkError')));
      triggerCardShake();
    } finally {
      setLoading(false);
    }
  };

  const onInvalidSubmit = (fieldErrors: FieldErrors<RegisterFormData>) => {
    triggerCardShake();
    if (fieldErrors.fullName || fieldErrors.phoneNumber || fieldErrors.email) {
      jumpToStep(0);
    } else if (fieldErrors.village || fieldErrors.district || fieldErrors.state) {
      jumpToStep(1);
    }
  };

  const activeMeta = useMemo(() => STEP_META[currentStep], [currentStep]);

  return (
    <SafeArea style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <View
          ref={scrollContainerRef}
          style={styles.keyboardView}
          onLayout={(e) => {
            if (!keyboardOpenRef.current) {
              closedHeightRef.current = e.nativeEvent.layout.height;
            }
          }}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom, 24) + 20 + keyboardOverlap },
            ]}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              if (pendingScrollTargetRef.current !== null && keyboardOpenRef.current) {
                const targetY = pendingScrollTargetRef.current;
                pendingScrollTargetRef.current = null;
                scrollRef.current?.scrollTo({ y: targetY, animated: true });
              }
            }}
            onScroll={(e) => {
              scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
            }}
          >
            {/* Top Navigation Bar */}
            <View style={styles.topBar}>
              <TouchableOpacity
                accessibilityLabel={t('common:back')}
                accessibilityRole="button"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={[
                  styles.backCircleBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
                onPress={handleBackPress}
              >
                <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
              </TouchableOpacity>

              <View
                style={[
                  styles.stepCountBadge,
                  {
                    backgroundColor: theme.colors.primaryLight,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.stepCountText, { color: theme.colors.primary }]}>
                  {t('onboarding:stepIndicator', {
                    current: currentStep + 1,
                    total: TOTAL_STEPS,
                  })}
                </Text>
              </View>

              <View style={styles.topBarActions}>
                <ThemeToggle size="sm" />
                <LanguageSelector compact />
              </View>
            </View>

            {/* Compact Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
                {t('onboarding:registerTitle')}
              </Text>
              <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                {t('onboarding:registerSubtitle')}
              </Text>
            </View>

            {/* Animated Stepper + Progress Bar */}
            <View style={styles.stepperContainer}>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: theme.colors.border },
                ]}
                onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
              >
                <Animated.View
                  style={[
                    styles.progressFill,
                    { backgroundColor: theme.colors.primary },
                    progressFillStyle,
                  ]}
                />
              </View>

              <View style={styles.stepNodesRow}>
                {STEP_META.map((meta, idx) => (
                  <StepNode
                    key={meta.shortKey}
                    canJump={idx <= maxVisitedStep && idx !== currentStep}
                    index={idx}
                    isActive={idx === currentStep}
                    isCompleted={idx < currentStep || (idx < maxVisitedStep && idx !== currentStep)}
                    label={t(meta.shortKey)}
                    theme={theme}
                    onPress={() => jumpToStep(idx)}
                  />
                ))}
              </View>
            </View>

            {errorMsg && (
              <View style={[styles.errorBox, { backgroundColor: theme.colors.dangerLight }]}>
                <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
                <Text style={[styles.errorText, { color: theme.colors.danger }]}>
                  {errorMsg}
                </Text>
              </View>
            )}

            {/* Animated Card Deck */}
            <View style={styles.deckWrapper}>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.deckPeekCard,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                  },
                  deckBackTwoStyle,
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.deckPeekCard,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                  },
                  deckBackOneStyle,
                ]}
              />

              <Animated.View style={cardAnimStyle}>
                <Card
                  elevated
                  contentStyle={styles.wizardCardContent}
                  style={[
                    styles.wizardCard,
                    {
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  {/* Card Step Header */}
                  <View style={styles.cardHeader}>
                    <View
                      style={[
                        styles.cardStepIconBox,
                        { backgroundColor: theme.colors.primaryLight },
                      ]}
                    >
                      <Ionicons
                        name={activeMeta.icon}
                        size={22}
                        color={theme.colors.primary}
                      />
                    </View>
                    <View style={styles.cardHeaderTextCol}>
                      <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
                        {t(activeMeta.titleKey)}
                      </Text>
                      <Text style={[styles.cardDesc, { color: theme.colors.textSecondary }]}>
                        {t(activeMeta.descKey)}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[styles.cardDivider, { backgroundColor: theme.colors.border }]}
                  />

                  {/* Step 1: Personal & Contact */}
                  {currentStep === 0 && (
                    <View style={styles.stepFieldsGroup}>
                      <Controller
                        control={control}
                        name="fullName"
                        render={({ field: { onChange, onBlur, value } }) => (
                          <Input
                            error={errors.fullName?.message}
                            label={t('onboarding:fullName')}
                            leftIcon={
                              <Ionicons
                                name="person-outline"
                                size={19}
                                color={theme.colors.textSecondary}
                              />
                            }
                            placeholder="e.g. Ramesh Patil"
                            returnKeyType="next"
                            value={value}
                            onBlur={onBlur}
                            onChangeText={onChange}
                            onFocus={handleInputFocus}
                          />
                        )}
                      />

                      <Controller
                        control={control}
                        name="phoneNumber"
                        render={({ field: { onChange, onBlur, value } }) => (
                          <Input
                            error={errors.phoneNumber?.message}
                            keyboardType="phone-pad"
                            label={t('onboarding:phoneNumber')}
                            leftIcon={
                              <Ionicons
                                name="call-outline"
                                size={19}
                                color={theme.colors.textSecondary}
                              />
                            }
                            placeholder="+91 98765 43210"
                            value={value}
                            onBlur={onBlur}
                            onChangeText={onChange}
                            onFocus={handleInputFocus}
                          />
                        )}
                      />

                      <Controller
                        control={control}
                        name="email"
                        render={({ field: { onChange, onBlur, value } }) => (
                          <Input
                            autoCapitalize="none"
                            containerStyle={styles.lastInputInCard}
                            error={errors.email?.message}
                            keyboardType="email-address"
                            label={t('onboarding:emailOptional')}
                            leftIcon={
                              <Ionicons
                                name="mail-outline"
                                size={19}
                                color={theme.colors.textSecondary}
                              />
                            }
                            placeholder="farmer@example.com"
                            value={value}
                            onBlur={onBlur}
                            onChangeText={onChange}
                            onFocus={handleInputFocus}
                          />
                        )}
                      />
                    </View>
                  )}

                  {/* Step 2: Farm Location, Land Size & Crops + Previous Info Preview */}
                  {currentStep === 1 && (
                    <View style={styles.stepFieldsGroup}>
                      <PreviousInfoBanner
                        editLabel={t('common:edit')}
                        email={watchedValues.email}
                        fullName={watchedValues.fullName || ''}
                        phoneNumber={watchedValues.phoneNumber || ''}
                        theme={theme}
                        title={t('onboarding:previousInfoTitle')}
                        onEdit={() => jumpToStep(0)}
                      />

                      <Controller
                        control={control}
                        name="village"
                        render={({ field: { onChange, onBlur, value } }) => (
                          <Input
                            error={errors.village?.message}
                            label={t('onboarding:village')}
                            leftIcon={
                              <Ionicons
                                name="location-outline"
                                size={19}
                                color={theme.colors.textSecondary}
                              />
                            }
                            placeholder="Gunjalwadi"
                            value={value}
                            onBlur={onBlur}
                            onChangeText={onChange}
                            onFocus={handleInputFocus}
                          />
                        )}
                      />

                      <View style={styles.rowFields}>
                        <View style={styles.halfField}>
                          <Controller
                            control={control}
                            name="district"
                            render={({ field: { onChange, onBlur, value } }) => (
                              <Input
                                error={errors.district?.message}
                                label={t('onboarding:district')}
                                placeholder="Ahilyanagar"
                                value={value}
                                onBlur={onBlur}
                                onChangeText={onChange}
                                onFocus={handleInputFocus}
                              />
                            )}
                          />
                        </View>
                        <View style={styles.halfField}>
                          <Controller
                            control={control}
                            name="state"
                            render={({ field: { onChange, onBlur, value } }) => (
                              <Input
                                error={errors.state?.message}
                                label={t('onboarding:state')}
                                placeholder="Maharashtra"
                                value={value}
                                onBlur={onBlur}
                                onChangeText={onChange}
                                onFocus={handleInputFocus}
                              />
                            )}
                          />
                        </View>
                      </View>

                      <Input
                        error={acresError || undefined}
                        keyboardType="decimal-pad"
                        label={t('onboarding:farmAreaLabel')}
                        leftIcon={
                          <Ionicons
                            name="analytics-outline"
                            size={19}
                            color={theme.colors.textSecondary}
                          />
                        }
                        placeholder="5"
                        value={acres}
                        onChangeText={(val) => {
                          setAcres(val);
                          if (acresError) setAcresError(null);
                        }}
                        onFocus={handleInputFocus}
                      />

                      <View style={styles.cropsSection}>
                        <View style={styles.cropsHeaderRow}>
                          <Text style={[styles.cropsLabel, { color: theme.colors.textPrimary }]}>
                            {t('onboarding:primaryCropsLabel')}
                          </Text>
                          <Text style={[styles.cropsCount, { color: theme.colors.primary }]}>
                            {t('onboarding:cropsSelectedCount', {
                              count: selectedCrops.length,
                            })}
                          </Text>
                        </View>
                        <Text style={[styles.cropsHint, { color: theme.colors.textSecondary }]}>
                          {t('onboarding:primaryCropsHint')}
                        </Text>

                        <View style={styles.cropsRow}>
                          {CROP_OPTIONS.map((crop) => (
                            <CropChip
                              key={crop}
                              crop={crop}
                              selected={selectedCrops.includes(crop)}
                              theme={theme}
                              onPress={() => toggleCrop(crop)}
                            />
                          ))}
                        </View>
                      </View>
                    </View>
                  )}

                  {/* Step 3: Full Previous Info Review + Security Password */}
                  {currentStep === 2 && (
                    <View style={styles.stepFieldsGroup}>
                      <ReviewSummarySection
                        acres={acres}
                        editLabel={t('common:edit')}
                        farmTitle={t('onboarding:reviewFarmTitle')}
                        personalTitle={t('onboarding:reviewPersonalTitle')}
                        selectedCrops={selectedCrops}
                        theme={theme}
                        values={watchedValues}
                        onJumpToStep={jumpToStep}
                      />

                      <Controller
                        control={control}
                        name="password"
                        render={({ field: { onChange, onBlur, value } }) => (
                          <Input
                            error={errors.password?.message}
                            hint={t('onboarding:passwordHint')}
                            label={t('onboarding:password')}
                            leftIcon={
                              <Ionicons
                                name="lock-closed-outline"
                                size={19}
                                color={theme.colors.textSecondary}
                              />
                            }
                            placeholder="••••••••"
                            secureTextEntry
                            value={value}
                            onBlur={onBlur}
                            onChangeText={onChange}
                            onFocus={handleInputFocus}
                          />
                        )}
                      />

                      <Controller
                        control={control}
                        name="confirmPassword"
                        render={({ field: { onChange, onBlur, value } }) => (
                          <Input
                            containerStyle={styles.lastInputInCard}
                            error={errors.confirmPassword?.message}
                            label={t('onboarding:confirmPassword')}
                            leftIcon={
                              <Ionicons
                                name="checkmark-circle-outline"
                                size={19}
                                color={theme.colors.textSecondary}
                              />
                            }
                            placeholder="••••••••"
                            secureTextEntry
                            value={value}
                            onBlur={onBlur}
                            onChangeText={onChange}
                            onFocus={handleInputFocus}
                          />
                        )}
                      />
                    </View>
                  )}

                  {/* Card Bottom Action Buttons (Back / Next / Submit) */}
                  <View style={styles.cardFooterRow}>
                    <Button
                      icon={
                        <Ionicons
                          name="arrow-back"
                          size={17}
                          color={theme.colors.primary}
                        />
                      }
                      iconPosition="left"
                      size="md"
                      style={styles.backBtn}
                      title={t('common:back')}
                      variant="outline"
                      onPress={handleBackPress}
                    />

                    {currentStep < TOTAL_STEPS - 1 ? (
                      <Button
                        icon={
                          <Ionicons
                            name="arrow-forward"
                            size={17}
                            color={theme.colors.white}
                          />
                        }
                        iconPosition="right"
                        size="md"
                        style={styles.nextBtn}
                        title={t('common:next')}
                        variant="primary"
                        onPress={handleNextStep}
                      />
                    ) : (
                      <Button
                        icon={
                          <Ionicons
                            name="checkmark-circle-outline"
                            size={18}
                            color={theme.colors.white}
                          />
                        }
                        iconPosition="right"
                        loading={loading}
                        size="md"
                        style={styles.nextBtn}
                        title={t('onboarding:registerButton')}
                        variant="primary"
                        onPress={() => handleSubmit(onSubmit, onInvalidSubmit)()}
                      />
                    )}
                  </View>
                </Card>
              </Animated.View>
            </View>

            {/* Footer Link */}
            <View style={styles.loginRow}>
              <Text style={[styles.hasAccountText, { color: theme.colors.textSecondary }]}>
                {t('onboarding:alreadyHaveAccount')}
              </Text>
              <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
                <Text style={[styles.loginLink, { color: theme.colors.primary }]}>
                  {' '}
                  {t('onboarding:loginHere')}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCountBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepCountText: {
    fontSize: 12,
    fontWeight: '700',
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  stepperContainer: {
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  progressTrack: {
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  stepNodesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepNodeWrapper: {
    flex: 1,
    alignItems: 'center',
  },
  stepNodeInner: {
    alignItems: 'center',
    gap: 5,
  },
  stepCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumber: {
    fontSize: 13,
    fontWeight: '800',
  },
  stepNodeLabel: {
    fontSize: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  deckWrapper: {
    position: 'relative',
    marginBottom: 16,
  },
  deckPeekCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
    borderRadius: 22,
    borderWidth: 1,
  },
  wizardCard: {
    borderRadius: 22,
    borderWidth: 1.2,
  },
  wizardCardContent: {
    padding: 18,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardStepIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderTextCol: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 2,
  },
  cardDesc: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  cardDivider: {
    height: 1,
    marginVertical: 14,
    opacity: 0.7,
  },
  stepFieldsGroup: {
    marginBottom: 8,
  },
  lastInputInCard: {
    marginBottom: 4,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  halfField: {
    flex: 1,
  },
  cropsSection: {
    marginTop: 2,
    marginBottom: 4,
  },
  cropsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  cropsLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  cropsCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  cropsHint: {
    fontSize: 12,
    marginBottom: 10,
  },
  cropsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  cropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  cropChipText: {
    fontSize: 13,
  },
  prevBanner: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
    overflow: 'hidden',
  },
  prevBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  prevBannerToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  prevIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevBannerTitleCol: {
    flex: 1,
  },
  prevBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  prevBannerPreview: {
    fontSize: 12,
    marginTop: 1,
  },
  prevBannerBody: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  prevInfoChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  prevDataPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    maxWidth: '100%',
  },
  prevDataText: {
    fontSize: 12,
    fontWeight: '600',
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  editPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  reviewStack: {
    gap: 10,
    marginBottom: 14,
  },
  reviewTile: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  reviewTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  reviewTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewTileTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  reviewPrimaryLine: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  reviewSecondaryLine: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  reviewMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 7,
  },
  reviewMiniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  reviewMiniBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  backBtn: {
    flex: 0.42,
  },
  nextBtn: {
    flex: 0.58,
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  hasAccountText: {
    fontSize: 14,
  },
  loginLink: {
    fontSize: 14,
    fontWeight: '700',
  },
});
