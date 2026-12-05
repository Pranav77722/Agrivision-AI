import React from 'react';
import {
  Pressable,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
  PressableProps,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { usePressScale } from '../../hooks/usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'left',
  style,
  textStyle,
  onPressIn,
  onPressOut,
  ...rest
}) => {
  const theme = useTheme();
  const isInactive = disabled || loading;
  const { animatedStyle, onPressInHandler, onPressOutHandler } = usePressScale(
    0.97,
    isInactive
  );

  const getContainerStyles = (): ViewStyle => {
    let bg = theme.colors.primary;
    let borderColor = 'transparent';
    let borderWidth = 0;

    if (variant === 'secondary') {
      bg = theme.colors.secondary;
    } else if (variant === 'outline') {
      bg = 'transparent';
      borderColor = theme.colors.primary;
      borderWidth = 1.5;
    } else if (variant === 'danger') {
      bg = theme.colors.danger;
    } else if (variant === 'ghost') {
      bg = 'transparent';
    }

    if (isInactive) {
      bg = variant === 'outline' || variant === 'ghost' ? 'transparent' : theme.colors.border;
      borderColor = theme.colors.border;
    }

    let minHeight = 48;
    let paddingVertical = 12;
    let paddingHorizontal = 18;

    if (size === 'sm') {
      minHeight = 40;
      paddingVertical = 8;
      paddingHorizontal = 14;
    } else if (size === 'lg') {
      minHeight = 54;
      paddingVertical = 14;
      paddingHorizontal = 22;
    }

    return {
      backgroundColor: bg,
      borderColor,
      borderWidth,
      minHeight,
      paddingVertical,
      paddingHorizontal,
      borderRadius: 14,
    };
  };

  const getTextColor = (): string => {
    if (isInactive) {
      return theme.colors.textMuted;
    }
    if (variant === 'outline' || variant === 'ghost') {
      return theme.colors.primary;
    }
    if (variant === 'secondary') {
      return '#0B2914';
    }
    return '#FFFFFF';
  };

  const textColor = getTextColor();

  return (
    <AnimatedPressable
      disabled={isInactive}
      style={[
        styles.base,
        getContainerStyles(),
        variant === 'primary' && !isInactive ? theme.shadows.sm : undefined,
        animatedStyle,
        style,
      ]}
      onPressIn={(e) => {
        onPressInHandler();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        onPressOutHandler();
        onPressOut?.(e);
      }}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {icon && iconPosition === 'left' && <>{icon}</>}
          <Text
            numberOfLines={1}
            style={[
              styles.text,
              {
                color: textColor,
                fontSize: size === 'sm' ? 13 : size === 'lg' ? 16 : 15,
                marginLeft: icon && iconPosition === 'left' ? 8 : 0,
                marginRight: icon && iconPosition === 'right' ? 8 : 0,
              },
              textStyle,
            ]}
          >
            {title}
          </Text>
          {icon && iconPosition === 'right' && <>{icon}</>}
        </>
      )}
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.1,
  },
});

export default Button;
