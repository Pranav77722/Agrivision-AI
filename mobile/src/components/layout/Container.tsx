import React from 'react';
import {
  ScrollView,
  View,
  StyleSheet,
  ViewStyle,
  RefreshControl,
  ScrollViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';

interface ContainerProps extends ScrollViewProps {
  children: React.ReactNode;
  scrollable?: boolean;
  padding?: boolean;
  withTabBarOffset?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
}

export const Container: React.FC<ContainerProps> = ({
  children,
  scrollable = true,
  padding = true,
  withTabBarOffset = false,
  refreshing = false,
  onRefresh,
  style,
  contentContainerStyle,
  ...rest
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const horizontalPad = padding ? theme.spacing.base : 0;
  const topPad = padding ? theme.spacing.base : 0;
  const bottomPad = withTabBarOffset
    ? Math.max(insets.bottom + 104, 114)
    : Math.max(insets.bottom + 24, 32);

  if (!scrollable) {
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.colors.background,
            paddingHorizontal: horizontalPad,
            paddingTop: topPad,
            paddingBottom: bottomPad,
          },
          style,
        ]}
      >
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingHorizontal: horizontalPad,
          paddingTop: topPad,
          paddingBottom: bottomPad,
        },
        contentContainerStyle,
      ]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            colors={[theme.colors.primary]}
            refreshing={refreshing}
            tintColor={theme.colors.primary}
            onRefresh={onRefresh}
          />
        ) : undefined
      }
      showsVerticalScrollIndicator={false}
      style={[styles.container, { backgroundColor: theme.colors.background }, style]}
      {...rest}
    >
      {children}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
});

export default Container;
