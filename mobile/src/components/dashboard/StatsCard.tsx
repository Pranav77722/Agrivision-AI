import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../hooks/useTheme';
import { Card } from '../ui/Card';

interface StatsCardProps {
  healthyCount: number;
  atRiskCount: number;
  criticalCount: number;
  totalScans: number;
}

export const StatsCard: React.FC<StatsCardProps> = ({
  healthyCount = 14,
  atRiskCount = 3,
  criticalCount = 1,
  totalScans = 18,
}) => {
  const { t } = useTranslation('dashboard');
  const theme = useTheme();

  return (
    <Card
      style={styles.card}
      subtitle={t('farmStatus')}
      title={t('cropHealthSummary')}
    >
      <View style={styles.statsRow}>
        <View
          style={[
            styles.statBox,
            {
              backgroundColor: theme.isDark ? '#0B2918' : '#EAF7EB',
              borderColor: theme.isDark ? '#14532D' : '#C5E6C9',
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: theme.colors.success }]} />
          <Text style={[styles.statValue, { color: theme.colors.success }]}>
            {healthyCount}
          </Text>
          <Text numberOfLines={2} style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            {t('healthyCrops')}
          </Text>
        </View>

        <View
          style={[
            styles.statBox,
            {
              backgroundColor: theme.isDark ? '#451A03' : '#FEF6DF',
              borderColor: theme.isDark ? '#78350F' : '#FDE68A',
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: theme.colors.warning }]} />
          <Text style={[styles.statValue, { color: theme.colors.warning }]}>
            {atRiskCount}
          </Text>
          <Text numberOfLines={2} style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            {t('atRisk')}
          </Text>
        </View>

        <View
          style={[
            styles.statBox,
            {
              backgroundColor: theme.isDark ? '#450A0A' : '#FEE2E2',
              borderColor: theme.isDark ? '#7F1D1D' : '#FECACA',
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: theme.colors.danger }]} />
          <Text style={[styles.statValue, { color: theme.colors.danger }]}>
            {criticalCount}
          </Text>
          <Text numberOfLines={2} style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            {t('critical')}
          </Text>
        </View>

        <View
          style={[
            styles.statBox,
            {
              backgroundColor: theme.isDark ? theme.colors.surfaceElevated : '#F4F9F3',
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: theme.colors.primary }]} />
          <Text style={[styles.statValue, { color: theme.colors.primary }]}>
            {totalScans}
          </Text>
          <Text numberOfLines={2} style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            {t('totalScans')}
          </Text>
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    marginVertical: 6,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  statBox: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    minHeight: 74,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 10.5,
    lineHeight: 13,
    marginTop: 4,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default StatsCard;
