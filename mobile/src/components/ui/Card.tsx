import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextStyle,
  Pressable,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { usePressScale } from '../../hooks/usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface CardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  headerStyle?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
  elevated?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  title,
  subtitle,
  action,
  onPress,
  style,
  contentStyle,
  headerStyle,
  titleStyle,
  elevated = true,
}) => {
  const theme = useTheme();
  const { animatedStyle, onPressInHandler, onPressOutHandler } = usePressScale(
    0.985,
    !onPress
  );

  const cardBody = (
    <>
      {(title || subtitle || action) && (
        <View
          style={[
            styles.header,
            {
              borderBottomColor: theme.colors.border,
              paddingHorizontal: 16,
              paddingTop: 15,
              paddingBottom: 10,
            },
            headerStyle,
          ]}
        >
          <View style={styles.headerText}>
            {title && (
              <Text style={[styles.title, { color: theme.colors.textPrimary }, titleStyle]}>
                {title}
              </Text>
            )}
            {subtitle && (
              <Text
                style={[
                  styles.subtitle,
                  { color: theme.colors.textSecondary, marginTop: 3 },
                ]}
              >
                {subtitle}
              </Text>
            )}
          </View>
          {action && <View style={styles.action}>{action}</View>}
        </View>
      )}
      <View style={[styles.content, { padding: 16 }, contentStyle]}>
        {children}
      </View>
    </>
  );

  const baseCardStyle = [
    styles.card,
    {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.border,
      borderRadius: 16,
    },
    elevated ? theme.shadows.sm : undefined,
    style as any,
  ];

  if (onPress) {
    return (
      <AnimatedPressable
        style={[...baseCardStyle, animatedStyle]}
        onPress={onPress}
        onPressIn={onPressInHandler}
        onPressOut={onPressOutHandler}
      >
        {cardBody}
      </AnimatedPressable>
    );
  }

  return <View style={baseCardStyle}>{cardBody}</View>;
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  action: {
    marginLeft: 8,
  },
  content: {
    width: '100%',
  },
});

export default Card;
