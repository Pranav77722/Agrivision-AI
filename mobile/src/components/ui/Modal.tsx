import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';

const MODAL_ANIM_MS = 240;
const MODAL_EASING = Easing.bezier(0.22, 1, 0.36, 1);

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  variant?: 'sheet' | 'center';
  maxWidth?: number;
  maxHeightPct?: `${number}%`;
  keyboardAware?: boolean;
  showHandle?: boolean;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
}

type ActiveModalContentProps = Omit<ModalProps, 'visible'>;

const ActiveModalContent: React.FC<ActiveModalContentProps> = ({
  onClose,
  title,
  subtitle,
  icon,
  headerLeft,
  headerRight,
  footer,
  variant = 'sheet',
  maxWidth,
  maxHeightPct,
  keyboardAware = false,
  showHandle,
  children,
  contentStyle,
  bodyStyle,
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const isSheet = variant === 'sheet';
  const resolvedShowHandle = showHandle ?? isSheet;
  const resolvedMaxWidth = maxWidth ?? (isSheet ? 560 : 420);
  const resolvedMaxHeight = maxHeightPct ?? (isSheet ? '88%' : '84%');

  const backdropOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const cardOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const cardTranslateY = useSharedValue(reducedMotion ? 0 : isSheet ? 44 : 14);
  const cardScale = useSharedValue(reducedMotion ? 1 : isSheet ? 1 : 0.95);

  useEffect(() => {
    if (reducedMotion) return;
    const timingCfg = { duration: MODAL_ANIM_MS, easing: MODAL_EASING };
    backdropOpacity.set(
      withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) })
    );
    cardOpacity.set(withTiming(1, timingCfg));
    cardTranslateY.set(withTiming(0, timingCfg));
    cardScale.set(withTiming(1, timingCfg));

    return () => {
      cancelAnimation(backdropOpacity);
      cancelAnimation(cardOpacity);
      cancelAnimation(cardTranslateY);
      cancelAnimation(cardScale);
    };
  }, [
    reducedMotion,
    backdropOpacity,
    cardOpacity,
    cardTranslateY,
    cardScale,
  ]);

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [
      { translateY: cardTranslateY.value },
      { scale: cardScale.value },
    ],
  }));

  const cardSurfaceBg = theme.colors.surface;
  const cardBorderColor = theme.isDark
    ? 'rgba(74, 222, 128, 0.16)'
    : theme.colors.border;
  const elevatedBadgeBg = theme.isDark
    ? 'rgba(34, 197, 94, 0.14)'
    : theme.colors.primaryLight;
  const closeBtnBg = theme.colors.surfaceElevated;
  const bottomSafePad = isSheet ? Math.max(insets.bottom + 14, 20) : 20;

  const hasHeader = Boolean(title || headerLeft || headerRight);

  const sheetCard = (
    <Animated.View
      style={[
        isSheet ? styles.sheetCard : styles.centerCard,
        {
          maxWidth: resolvedMaxWidth,
          maxHeight: resolvedMaxHeight,
          backgroundColor: cardSurfaceBg,
          borderColor: cardBorderColor,
          paddingBottom: footer ? 0 : bottomSafePad,
        },
        cardAnimStyle,
        contentStyle,
      ]}
    >
      {resolvedShowHandle && (
        <View style={styles.handleRow}>
          <View
            style={[
              styles.handlePill,
              {
                backgroundColor: theme.isDark
                  ? 'rgba(157, 180, 165, 0.35)'
                  : 'rgba(83, 103, 89, 0.25)',
              },
            ]}
          />
        </View>
      )}

      {hasHeader && (
        <View
          style={[
            styles.headerRow,
            {
              borderBottomColor: theme.isDark
                ? 'rgba(255, 255, 255, 0.08)'
                : 'rgba(14, 41, 20, 0.08)',
            },
          ]}
        >
          <View style={styles.headerLeftGroup}>
            {headerLeft}
            {Boolean(icon) && !headerLeft && (
              <View
                style={[styles.headerIconBadge, { backgroundColor: elevatedBadgeBg }]}
              >
                <Ionicons
                  color={theme.colors.primary}
                  name={icon}
                  size={19}
                />
              </View>
            )}
            {(Boolean(title) || Boolean(subtitle)) && (
              <View style={styles.headerTextCol}>
                {Boolean(title) && (
                  <Text
                    numberOfLines={2}
                    style={[styles.titleText, { color: theme.colors.textPrimary }]}
                  >
                    {title}
                  </Text>
                )}
                {Boolean(subtitle) && (
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.subtitleText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {subtitle}
                  </Text>
                )}
              </View>
            )}
          </View>

          <View style={styles.headerRightGroup}>
            {headerRight}
            <TouchableOpacity
              accessibilityLabel="Close dialog"
              accessibilityRole="button"
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={[
                styles.closeCircleBtn,
                {
                  backgroundColor: closeBtnBg,
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={onClose}
            >
              <Ionicons
                color={theme.colors.textSecondary}
                name="close"
                size={18}
              />
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={[styles.bodyWrap, bodyStyle]}>{children}</View>

      {Boolean(footer) && (
        <View
          style={[
            styles.footerBar,
            {
              backgroundColor: cardSurfaceBg,
              borderTopColor: theme.isDark
                ? 'rgba(255, 255, 255, 0.08)'
                : 'rgba(14, 41, 20, 0.08)',
              paddingBottom: bottomSafePad,
            },
          ]}
        >
          {footer}
        </View>
      )}
    </Animated.View>
  );

  return (
    <View style={styles.modalRoot}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.backdropDim,
          backdropAnimStyle,
        ]}
      />
      <Pressable
        accessibilityLabel="Dismiss modal"
        accessibilityRole="button"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />

      {keyboardAware ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          pointerEvents="box-none"
          style={[
            styles.positioner,
            isSheet ? styles.sheetPositioner : styles.centerPositioner,
          ]}
        >
          {sheetCard}
        </KeyboardAvoidingView>
      ) : (
        <View
          pointerEvents="box-none"
          style={[
            styles.positioner,
            isSheet ? styles.sheetPositioner : styles.centerPositioner,
          ]}
        >
          {sheetCard}
        </View>
      )}
    </View>
  );
};

export const Modal: React.FC<ModalProps> = ({
  visible,
  onClose,
  ...rest
}) => {
  if (!visible) return null;

  return (
    <RNModal
      animationType="none"
      navigationBarTranslucent
      statusBarTranslucent
      transparent
      visible={visible}
      onRequestClose={onClose}
    >
      <ActiveModalContent onClose={onClose} {...rest} />
    </RNModal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdropDim: {
    backgroundColor: 'rgba(5, 13, 8, 0.62)',
  },
  positioner: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  sheetPositioner: {
    justifyContent: 'flex-end',
  },
  centerPositioner: {
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  sheetCard: {
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.24,
        shadowRadius: 18,
      },
      android: {
        elevation: 24,
      },
    }),
  },
  centerCard: {
    width: '100%',
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.26,
        shadowRadius: 24,
      },
      android: {
        elevation: 24,
      },
    }),
  },
  handleRow: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handlePill: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  headerIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  titleText: {
    fontSize: 17.5,
    fontWeight: '800',
    letterSpacing: -0.25,
  },
  subtitleText: {
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 17,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyWrap: {
    flexShrink: 1,
    width: '100%',
  },
  footerBar: {
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

export default Modal;
