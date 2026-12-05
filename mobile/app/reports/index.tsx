import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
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
import { useReportStore } from '../../src/store/reportStore';
import { reportPdfService } from '../../src/services/reportPdfService';
import { FarmReport } from '../../src/types';
import { formatConfidence, formatDate } from '../../src/utils/formatters';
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

  const reports = useReportStore((s) => s.reports);
  const isSyncing = useReportStore((s) => s.isSyncing);
  const busyId = useReportStore((s) => s.busyId);
  const syncReports = useReportStore((s) => s.syncReports);
  const createOrReuseReport = useReportStore((s) => s.createOrReuseReport);
  const shareExistingReport = useReportStore((s) => s.shareExistingReport);
  const saveExistingReportToDevice = useReportStore(
    (s) => s.saveExistingReportToDevice
  );
  const shareDiagnosisPdf = useReportStore((s) => s.shareDiagnosisPdf);
  const deleteReport = useReportStore((s) => s.deleteReport);

  useEffect(() => {
    syncReports();
  }, [syncReports]);

  const handleGeneratePdfReport = async () => {
    if (!activeDiagnosis) {
      Alert.alert(
        'Scan Required',
        'Please run a crop leaf diagnosis before generating an official PDF report.'
      );
      return;
    }
    try {
      const { report, pdfUri, createdNow } = await createOrReuseReport(
        activeDiagnosis,
        user
      );
      Alert.alert(
        createdNow ? 'PDF Report Created' : 'PDF Report Ready',
        `Official PDF report #${report.id} is ready (${report.crop.toUpperCase()} - ${report.disease}).`,
        [
          {
            text: t('reports:saveToDevice', { defaultValue: 'Save to Device' }),
            onPress: async () => {
              try {
                await reportPdfService.savePdfToDevice(pdfUri, report);
              } catch (err: any) {
                Alert.alert(t('common:error'), err?.message || 'Failed to save PDF.');
              }
            },
          },
          {
            text: t('reports:sharePdfShort', { defaultValue: 'Share PDF' }),
            onPress: async () => {
              try {
                await reportPdfService.sharePdfFile(pdfUri, report);
              } catch (err: any) {
                Alert.alert(t('common:error'), err?.message || 'Failed to share PDF.');
              }
            },
          },
          { text: t('common:ok', { defaultValue: 'OK' }), style: 'cancel' },
        ]
      );
    } catch (err: any) {
      Alert.alert(
        t('common:error'),
        err?.message || 'Unable to create PDF diagnostic report.'
      );
    }
  };

  const handleDeleteReport = (id: string) => {
    Alert.alert('Delete Report', 'Remove this PDF report from Firebase and device?', [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteReport(id),
      },
    ]);
  };

  const handleSaveReport = async (rep: FarmReport) => {
    try {
      await saveExistingReportToDevice(rep, history, user);
    } catch (err: any) {
      Alert.alert(
        t('common:error'),
        err?.message || 'Failed to save PDF report to device storage.'
      );
    }
  };

  const handleShareReport = async (rep: FarmReport) => {
    try {
      await shareExistingReport(rep, history, user);
    } catch (err: any) {
      Alert.alert(
        t('common:error'),
        err?.message || 'Unable to prepare and share PDF report right now.'
      );
    }
  };

  const isGeneratingMain = Boolean(activeDiagnosis && busyId === activeDiagnosis.id);

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        rightElement={
          activeDiagnosis ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Share active PDF report"
              disabled={isGeneratingMain}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              onPress={() =>
                shareDiagnosisPdf(activeDiagnosis, user).catch((err: any) =>
                  Alert.alert(t('common:error'), err?.message || 'Share failed.')
                )
              }
            >
              {isGeneratingMain ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name="share-social-outline"
                  size={22}
                  color={theme.colors.primary}
                />
              )}
            </TouchableOpacity>
          ) : undefined
        }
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
        refreshControl={
          <RefreshControl
            colors={[theme.colors.primary]}
            refreshing={isSyncing}
            tintColor={theme.colors.primary}
            onRefresh={syncReports}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <Button
          disabled={!activeDiagnosis}
          icon={<Ionicons name="document-attach-outline" size={20} color="#FFFFFF" />}
          loading={isGeneratingMain}
          size="lg"
          style={styles.generateBtn}
          title={
            activeDiagnosis
              ? t('reports:generateReport')
              : 'Scan a Leaf to Generate PDF Report'
          }
          variant="primary"
          onPress={handleGeneratePdfReport}
        />

        {reports.length === 0 ? (
          <EmptyState
            actionTitle={activeDiagnosis ? 'Create PDF Report' : 'Scan Leaf'}
            description={
              activeDiagnosis
                ? `Generate a downloadable PDF advisory report for your ${activeDiagnosis.crop} scan (${activeDiagnosis.diseaseName}), then save to your device or share via WhatsApp and other apps.`
                : 'No saved PDF reports yet. Complete a crop diagnosis to generate, save, and share PDF reports.'
            }
            icon="document-text-outline"
            title="No PDF Reports Yet"
            onAction={
              activeDiagnosis
                ? handleGeneratePdfReport
                : () => router.push('/(tabs)/diagnose' as any)
            }
          />
        ) : (
          reports.map((report) => {
            const isBusy = busyId === report.id;
            const hasPdf = reportPdfService.hasLocalPdf(report.pdfUri);
            const confText = formatConfidence(report.confidence ?? 90);
            return (
              <Card key={report.id} style={styles.reportCard}>
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.reportNum, { color: theme.colors.primary }]}>
                      {t('reports:reportNumber', { id: report.id })}
                    </Text>
                    <Text style={[styles.genDate, { color: theme.colors.textMuted }]}>
                      {t('reports:generatedOn', {
                        date: formatDate(report.generatedDate, 'dd MMM yyyy'),
                      })}
                    </Text>
                  </View>
                  <View style={styles.headerBadges}>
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
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={theme.colors.danger}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View
                  style={[
                    styles.pdfStatusPill,
                    {
                      backgroundColor: hasPdf
                        ? theme.isDark
                          ? '#052E16'
                          : '#ECFDF5'
                        : theme.isDark
                        ? '#1C1917'
                        : '#FFFBEB',
                      borderColor: hasPdf ? '#22C55E' : '#F59E0B',
                    },
                  ]}
                >
                  <Ionicons
                    name={hasPdf ? 'document-text' : 'sparkles-outline'}
                    size={14}
                    color={hasPdf ? '#15803D' : '#D97706'}
                  />
                  <Text
                    style={[
                      styles.pdfStatusText,
                      { color: hasPdf ? '#15803D' : '#B45309' },
                    ]}
                  >
                    {hasPdf
                      ? `PDF File Created • Ready to Save & Share (${confText})`
                      : `PDF will be created automatically on Save or Share (${confText})`}
                  </Text>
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
                    icon={
                      <Ionicons
                        name="download-outline"
                        size={17}
                        color={theme.colors.primary}
                      />
                    }
                    loading={isBusy}
                    size="sm"
                    style={styles.actionBtn}
                    title={t('reports:saveToDevice', { defaultValue: 'Save PDF' })}
                    variant="outline"
                    onPress={() => handleSaveReport(report)}
                  />
                  <Button
                    icon={
                      <Ionicons name="share-social-outline" size={17} color="#FFFFFF" />
                    }
                    loading={isBusy}
                    size="sm"
                    style={styles.actionBtn}
                    title={t('reports:sharePdfShort', { defaultValue: 'Share PDF' })}
                    variant="primary"
                    onPress={() => handleShareReport(report)}
                  />
                </View>
                <Text style={[styles.shareHint, { color: theme.colors.textMuted }]}>
                  Share sends the `.pdf` file via WhatsApp, Gmail, Drive, Telegram & all phone apps.
                </Text>
              </Card>
            );
          })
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
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reportNum: {
    fontSize: 16,
    fontWeight: '800',
  },
  genDate: {
    fontSize: 11,
    marginTop: 2,
  },
  pdfStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  pdfStatusText: {
    fontSize: 11.5,
    fontWeight: '700',
    flex: 1,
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
  shareHint: {
    fontSize: 11,
    marginTop: 8,
    textAlign: 'center',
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
