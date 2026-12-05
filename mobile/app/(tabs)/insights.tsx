import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { LineChart, BarChart, ProgressChart } from 'react-native-chart-kit';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { Card } from '../../src/components/ui/Card';
import { Button } from '../../src/components/ui/Button';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useAuthStore } from '../../src/store/authStore';
import { formatDate } from '../../src/utils/formatters';
import { useTheme } from '../../src/hooks/useTheme';

const { width } = Dimensions.get('window');
const chartWidth = width - 48;

export default function InsightsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const history = useDiagnosisStore((s) => s.history);
  const syncFromFirebase = useDiagnosisStore((s) => s.syncFromFirebase);
  const user = useAuthStore((s) => s.user);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncFromFirebase();
    setRefreshing(false);
  };

  const analytics = useMemo(() => {
    const total = history.length;
    if (total === 0) {
      return {
        total: 0,
        healthScorePct: 0,
        healthyCount: 0,
        mildCount: 0,
        severeCount: 0,
        ratios: [0, 0, 0],
        trendLabels: [] as string[],
        trendValues: [] as number[],
        diseaseLabels: [] as string[],
        diseaseCounts: [] as number[],
      };
    }

    let healthy = 0;
    let mild = 0;
    let severe = 0;
    const diseaseMap = new Map<string, number>();

    for (const item of history) {
      const sev = item.severity?.severityClass || (item.isHealthy ? 'healthy' : 'moderate');
      if (item.isHealthy || sev === 'healthy') healthy += 1;
      else if (sev === 'severe' || sev === 'critical') severe += 1;
      else mild += 1;

      const label = (item.diseaseName || 'Unknown')
        .replace(/\s*\(.*?\)/g, '')
        .split(/\s+/)
        .slice(0, 2)
        .join(' ');
      diseaseMap.set(label, (diseaseMap.get(label) || 0) + 1);
    }

    const weightedScore = ((healthy * 100 + mild * 65 + severe * 20) / total);
    const healthScorePct = Math.round(weightedScore * 10) / 10;

    const chronological = [...history].slice(0, 6).reverse();
    const trendLabels = chronological.map((d) => formatDate(d.createdAt, 'dd/MM'));
    const trendValues = chronological.map((d) => Math.round(Number(d.confidence || 85)));

    const topDiseases = Array.from(diseaseMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      total,
      healthScorePct,
      healthyCount: healthy,
      mildCount: mild,
      severeCount: severe,
      ratios: [
        Math.round((healthy / total) * 100) / 100,
        Math.round((mild / total) * 100) / 100,
        Math.round((severe / total) * 100) / 100,
      ],
      trendLabels,
      trendValues,
      diseaseLabels: topDiseases.map(([k]) => (k.length > 10 ? k.slice(0, 9) + '…' : k)),
      diseaseCounts: topDiseases.map(([, v]) => v),
    };
  }, [history]);

  const now = new Date();
  const monthTag = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const primaryCrop = user?.primaryCrops?.[0] || 'Crop';

  const chartConfig = {
    backgroundGradientFrom: theme.colors.surface,
    backgroundGradientTo: theme.colors.surface,
    color: (opacity = 1) =>
      theme.isDark ? `rgba(34, 197, 94, ${opacity})` : `rgba(20, 83, 45, ${opacity})`,
    labelColor: (opacity = 1) =>
      theme.isDark ? `rgba(241, 245, 249, ${opacity})` : `rgba(23, 32, 51, ${opacity})`,
    strokeWidth: 2.5,
    barPercentage: 0.6,
    decimalPlaces: 0,
    propsForDots: {
      r: '5',
      strokeWidth: '2',
      stroke: theme.colors.primary,
    },
  };

  return (
    <SafeArea style={styles.safeArea}>
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
          Farm Analytics & Insights
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
          Live metrics computed from {analytics.total} Firebase-synced scan
          {analytics.total === 1 ? '' : 's'}
        </Text>
      </View>

      <Container
        contentContainerStyle={styles.containerContent}
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        {analytics.total === 0 ? (
          <Card style={styles.emptyCard}>
            <View style={[styles.emptyIconCircle, { backgroundColor: theme.colors.primaryLight }]}>
              <Ionicons name="bar-chart-outline" size={36} color={theme.colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}>
              No Scan Analytics Yet
            </Text>
            <Text style={[styles.emptySub, { color: theme.colors.textSecondary }]}>
              Scan a crop leaf or tuber to populate your live Plot Health Index, confidence trends,
              and disease breakdown.
            </Text>
            <Button
              icon={<Ionicons name="camera" size={18} color="#FFFFFF" />}
              size="md"
              title="Scan First Crop Leaf"
              variant="primary"
              onPress={() => router.push('/(tabs)/diagnose' as any)}
            />
          </Card>
        ) : (
          <>
            {/* Overall Health Score Card */}
            <Card
              subtitle={`${analytics.healthyCount} Healthy • ${analytics.mildCount} Mild/Mod • ${analytics.severeCount} Severe`}
              title="Overall Plot Health Index"
              style={styles.card}
            >
              <View style={styles.ratioRow}>
                <View style={styles.scoreBox}>
                  <Text
                    style={[
                      styles.scoreNumber,
                      {
                        color:
                          analytics.healthScorePct >= 75
                            ? theme.colors.success
                            : analytics.healthScorePct >= 50
                            ? theme.colors.warning
                            : theme.colors.danger,
                      },
                    ]}
                  >
                    {analytics.healthScorePct}%
                  </Text>
                  <Text style={[styles.scoreDesc, { color: theme.colors.textSecondary }]}>
                    {analytics.healthScorePct >= 75
                      ? 'Healthy Plot Condition'
                      : analytics.healthScorePct >= 50
                      ? 'Monitor & Treat Mild Spots'
                      : 'Immediate Intervention Advised'}
                  </Text>
                </View>
                <ProgressChart
                  chartConfig={{
                    ...chartConfig,
                    color: (opacity = 1) => `rgba(22, 163, 74, ${opacity})`,
                  }}
                  data={{
                    labels: ['Healthy', 'Mild/Mod', 'Severe'],
                    data: analytics.ratios,
                  }}
                  height={120}
                  hideLegend={false}
                  radius={26}
                  strokeWidth={8}
                  width={chartWidth * 0.56}
                />
              </View>
            </Card>

            {/* Scan Confidence History */}
            <Card
              subtitle="AI Confidence Across Recent Scans"
              title="Diagnostic Confidence Trend (%)"
              style={styles.card}
            >
              {analytics.trendValues.length >= 2 ? (
                <LineChart
                  bezier
                  chartConfig={chartConfig}
                  data={{
                    labels: analytics.trendLabels,
                    datasets: [
                      {
                        data: analytics.trendValues,
                        color: (opacity = 1) => `rgba(22, 163, 74, ${opacity})`,
                        strokeWidth: 2.5,
                      },
                    ],
                  }}
                  height={190}
                  style={styles.chart}
                  width={chartWidth}
                />
              ) : (
                <Text style={[styles.needMoreText, { color: theme.colors.textSecondary }]}>
                  Latest confidence: {analytics.trendValues[0]}% — scan one more leaf to plot the
                  multi-scan trendline.
                </Text>
              )}
            </Card>

            {/* Top Detected Conditions */}
            <Card
              subtitle="Observed Incident Counts"
              title="Detected Conditions Breakdown"
              style={styles.card}
            >
              <BarChart
                chartConfig={chartConfig}
                data={{
                  labels: analytics.diseaseLabels,
                  datasets: [{ data: analytics.diseaseCounts }],
                }}
                fromZero
                height={200}
                showValuesOnTopOfBars
                style={styles.chart}
                width={chartWidth}
                yAxisLabel=""
                yAxisSuffix=""
              />
            </Card>
          </>
        )}

        {/* Seasonal Agriculture Calendar */}
        <Card
          subtitle={`Tailored for ${user?.district || 'Maharashtra'} • ${primaryCrop}`}
          title="Seasonal Field Operations"
          style={styles.card}
        >
          <View style={styles.calendarItem}>
            <View style={[styles.dateBadge, { backgroundColor: theme.colors.primaryLight }]}>
              <Text style={[styles.dateMonth, { color: theme.colors.primary }]}>{monthTag}</Text>
              <Text style={[styles.dateDay, { color: theme.colors.primary }]}>
                {String(now.getDate()).padStart(2, '0')}
              </Text>
            </View>
            <View style={styles.taskContent}>
              <Text style={[styles.taskTitle, { color: theme.colors.textPrimary }]}>
                Morning Canopy Inspection ({primaryCrop})
              </Text>
              <Text style={[styles.taskDesc, { color: theme.colors.textSecondary }]}>
                Check lower leaves early morning for blight rings, rust pustules, and moisture spots.
              </Text>
            </View>
          </View>

          <View style={styles.calendarItem}>
            <View style={[styles.dateBadge, { backgroundColor: theme.colors.warningLight }]}>
              <Text style={[styles.dateMonth, { color: '#B45309' }]}>TIP</Text>
              <Ionicons name="shield-checkmark-outline" size={16} color="#B45309" />
            </View>
            <View style={styles.taskContent}>
              <Text style={[styles.taskTitle, { color: theme.colors.textPrimary }]}>
                Preventive IPM & Sanitation
              </Text>
              <Text style={[styles.taskDesc, { color: theme.colors.textSecondary }]}>
                Prune infected foliage safely and consult Recommendations before spraying.
              </Text>
            </View>
          </View>
        </Card>
      </Container>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  containerContent: {
    paddingBottom: 110,
  },
  emptyCard: {
    alignItems: 'center',
    padding: 24,
    marginVertical: 12,
    gap: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  card: {
    marginVertical: 10,
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
  },
  needMoreText: {
    fontSize: 13,
    lineHeight: 20,
    paddingVertical: 8,
  },
  ratioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreBox: {
    flex: 1,
  },
  scoreNumber: {
    fontSize: 32,
    fontWeight: '800',
  },
  scoreDesc: {
    fontSize: 13,
    marginTop: 4,
  },
  calendarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  dateBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: '800',
  },
  dateDay: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: -2,
  },
  taskContent: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  taskDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
});
