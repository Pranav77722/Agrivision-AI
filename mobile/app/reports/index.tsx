import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Share, Alert, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import { Card } from '../../src/components/ui/Card';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { EmptyState } from '../../src/components/common/EmptyState';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useAuthStore } from '../../src/store/authStore';
import { firebaseDbService } from '../../src/services/firebase';
import { FarmReport } from '../../src/types';
import { formatDate } from '../../src/utils/formatters';
import { useTheme } from '../../src/hooks/useTheme';

export default function ReportsScreen() {
  const { t } = useTranslation(['reports', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const currentDiagnosis = useDiagnosisStore((s) => s.currentDiagnosis);
  const history = useDiagnosisStore((s) => s.history);
  const activeDiagnosis = currentDiagnosis || history[0] || null;

  const [reports, setReports] = useState<FarmReport[]>([]);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    firebaseDbService.getReports(20).then((items) => {
      if (items.length > 0) setReports(items);
    });
  }, []);

  const handleGenerateReport = async () => {
    if (!activeDiagnosis) {
      Alert.alert('Scan Required', 'Please run a crop leaf diagnosis before generating an official report.');
      return;
    }
    setGenerating(true);
    const newReport: FarmReport = {
      id: `REP-${Math.floor(1000 + Math.random() * 9000)}`,
      diagnosisId: activeDiagnosis.id,
      farmerName: user?.fullName || 'Farmer',
      crop: activeDiagnosis.crop,
      disease: activeDiagnosis.diseaseName,
      confidence: activeDiagnosis.confidence,
      severity: activeDiagnosis.severity.severityClass,
      generatedDate: new Date().toISOString(),
    };

    setReports((prev) => [newReport, ...prev]);
    const saved = await firebaseDbService.saveReport(newReport);
    setGenerating(false);
    Alert.alert(
      t('common:success'),
      saved
        ? 'Official Diagnostic Report generated and saved to Firebase.'
        : 'Report generated on device.'
    );
  };

  const handleDeleteReport = (id: string) => {
    Alert.alert('Delete Report', 'Remove this report from Firebase and list?', [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setReports((prev) => prev.filter((r) => r.id !== id));
          await firebaseDbService.deleteReport(id);
        },
      },
    ]);
  };

  const handleShareReport = async (rep: FarmReport) => {
    try {
      await Share.share({
        title: `Agrivision AI+ Official Report ${rep.id}`,
        message: `*AGRIVISION AI+ OFFICIAL ADVISORY REPORT*\nReport ID: #${rep.id}\nFarmer: ${rep.farmerName}\nCrop: ${rep.crop.toUpperCase()}\nDiagnosed: ${rep.disease}\nSeverity: ${rep.severity.toUpperCase()}\nDate: ${formatDate(rep.generatedDate)}\nVerified against ICAR Indian agronomy norms.`,
      });
    } catch (e) {
      console.warn('Share error:', e);
    }
  };

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        showBack
        subtitle={t('reports:subtitle')}
        title={t('reports:title')}
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace('/(tabs)' as any)
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Button
          disabled={!activeDiagnosis}
          icon={<Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />}
          loading={generating}
          size="lg"
          style={styles.generateBtn}
          title={
            activeDiagnosis
              ? t('reports:generateReport')
              : 'Scan a Leaf to Generate Report'
          }
          variant="primary"
          onPress={handleGenerateReport}
        />

        {reports.length === 0 ? (
          <EmptyState
            actionTitle={activeDiagnosis ? 'Create Report Now' : 'Scan Leaf'}
            description={
              activeDiagnosis
                ? `Generate a shareable advisory report for your latest ${activeDiagnosis.crop} scan (${activeDiagnosis.diseaseName}).`
                : 'No saved reports yet. Complete a crop diagnosis to generate and store reports in Firebase.'
            }
            icon="document-text-outline"
            title="No Reports Yet"
            onAction={
              activeDiagnosis
                ? handleGenerateReport
                : () => router.push('/(tabs)/diagnose' as any)
            }
          />
        ) : (
          reports.map((report) => (
            <Card key={report.id} style={styles.reportCard}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={[styles.reportNum, { color: theme.colors.primary }]}>
                    {t('reports:reportNumber', { id: report.id })}
                  </Text>
                  <Text style={[styles.genDate, { color: theme.colors.textMuted }]}>
                    {t('reports:generatedOn', {
                      date: formatDate(report.generatedDate, 'dd MMM yyyy'),
                    })}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Badge
                    label={report.severity.toUpperCase()}
                    variant={
                      report.severity === 'mild' || report.severity === 'healthy'
                        ? 'success'
                        : 'danger'
                    }
                  />
                  <TouchableOpacity
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    onPress={() => handleDeleteReport(report.id)}
                  >
                    <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.detailRow}>
                <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
                  {t('reports:farmerName')}:
                </Text>
                <Text style={[styles.value, { color: theme.colors.textPrimary }]}>
                  {report.farmerName}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
                  {t('reports:cropDiagnosed')}:
                </Text>
                <Text style={[styles.value, { color: theme.colors.textPrimary }]}>
                  {report.crop.toUpperCase()}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
                  {t('reports:conditionDetected')}:
                </Text>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.value,
                    { color: theme.colors.textPrimary, flex: 1, textAlign: 'right' },
                  ]}
                >
                  {report.disease}
                </Text>
              </View>

              <View style={styles.buttonRow}>
                <Button
                  icon={<Ionicons name="share-social-outline" size={16} color="#FFFFFF" />}
                  size="sm"
                  style={styles.actionBtn}
                  title={t('common:share')}
                  variant="primary"
                  onPress={() => handleShareReport(report)}
                />
              </View>
            </Card>
          ))
        )}

        <Card style={styles.disclaimerCard}>
          <Ionicons name="shield-checkmark" size={24} color={theme.colors.primary} />
          <Text style={[styles.disclaimerText, { color: theme.colors.textSecondary }]}>
            {t('reports:officialDisclaimer')}
          </Text>
        </Card>
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  generateBtn: {
    marginBottom: 16,
  },
  reportCard: {
    marginVertical: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reportNum: {
    fontSize: 16,
    fontWeight: '800',
  },
  genDate: {
    fontSize: 11,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(150, 150, 150, 0.15)',
    marginVertical: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
  },
  value: {
    fontSize: 13,
    fontWeight: '700',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  actionBtn: {
    flex: 1,
  },
  disclaimerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
});
