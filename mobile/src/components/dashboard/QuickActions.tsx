import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';
import { usePressScale } from '../../hooks/usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ActionTileProps {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bgColor: string;
  onPress: () => void;
}

const ActionTile: React.FC<ActionTileProps> = ({
  title,
  subtitle,
  icon,
  color,
  bgColor,
  onPress,
}) => {
  const theme = useTheme();
  const { animatedStyle, onPressInHandler, onPressOutHandler } = usePressScale(0.97);

  return (
    <AnimatedPressable
      style={[
        styles.actionCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
        theme.shadows.sm,
        animatedStyle,
      ]}
      onPress={onPress}
      onPressIn={onPressInHandler}
      onPressOut={onPressOutHandler}
    >
      <View style={[styles.iconContainer, { backgroundColor: bgColor }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <View style={styles.textWrap}>
        <Text
          numberOfLines={2}
          style={[styles.actionLabel, { color: theme.colors.textPrimary }]}
        >
          {title}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.actionSub, { color: theme.colors.textSecondary }]}
        >
          {subtitle}
        </Text>
      </View>
    </AnimatedPressable>
  );
};

export const QuickActions: React.FC = () => {
  const { t } = useTranslation('dashboard');
  const theme = useTheme();
  const router = useRouter();

  const actions = [
    {
      title: t('scanCrop'),
      subtitle: '133-Class ML',
      icon: 'camera' as const,
      color: theme.isDark ? '#4ADE80' : '#155D2B',
      bgColor: theme.isDark ? '#0B2918' : '#EAF7EB',
      onPress: () => router.push('/diagnosis/camera' as any),
    },
    {
      title: t('pestCheck'),
      subtitle: 'Insect Radar',
      icon: 'bug' as const,
      color: theme.isDark ? '#F87171' : '#DC2626',
      bgColor: theme.isDark ? '#450A0A' : '#FEE2E2',
      onPress: () => router.push('/pest' as any),
    },
    {
      title: t('yieldPredict'),
      subtitle: 'Harvest Forecast',
      icon: 'trending-up' as const,
      color: theme.isDark ? '#F4B942' : '#D97706',
      bgColor: theme.isDark ? '#451A03' : '#FEF6DF',
      onPress: () => router.push('/yield' as any),
    },
    {
      title: 'Kisan Advisor',
      subtitle: '24/7 Crop Help',
      icon: 'chatbubble-ellipses' as const,
      color: theme.isDark ? '#D99B66' : '#8D5524',
      bgColor: theme.isDark ? '#331E0D' : '#F6ECE1',
      onPress: () => router.push('/assistant' as any),
    },
  ];

  return (
    <View style={styles.container}>
      <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
        {t('quickActionsTitle')}
      </Text>
      <View style={styles.grid}>
        {actions.map((item, index) => (
          <View key={index} style={styles.gridCell}>
            <ActionTile
              bgColor={item.bgColor}
              color={item.color}
              icon={item.icon}
              subtitle={item.subtitle}
              title={item.title}
              onPress={item.onPress}
            />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 10,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    marginHorizontal: -5,
  },
  gridCell: {
    width: '50%',
    padding: 5,
  },
  actionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    minHeight: 78,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  actionLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 17,
  },
  actionSub: {
    fontSize: 11,
    marginTop: 2,
  },
});

export default QuickActions;
