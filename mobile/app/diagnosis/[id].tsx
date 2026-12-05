import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import { ResultCard } from '../../src/components/diagnosis/ResultCard';
import { Button } from '../../src/components/ui/Button';
import { EmptyState } from '../../src/components/common/EmptyState';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useAuthStore } from '../../src/store/authStore';
import { useReportStore } from '../../src/store/reportStore';
import { useTheme } from '../../src/hooks/useTheme';

export default function DiagnosisDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['diagnosis', 'common', 'reports']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const history = useDiagnosisStore((s) => s.history);
  const currentDiagnosis = useDiagnosisStore((s) => s.currentDiagnosis);
  const isSyncing = useDiagnosisStore((s) => s.isSyncing);
  const isLoading = useDiagnosisStore((s) => s.isLoading);
  const deletingId = useDiagnosisStore((s) => s.deletingId);
  const setCurrentDiagnosis = useDiagnosisStore((s) => s.setCurrentDiagnosis);
  const syncFromFirebase = useDiagnosisStore((s) => s.syncFromFirebase);
  const removeDiagnosis = useDiagnosisStore((s) => s.removeDiagnosis);
  const createOrReuseReport = useReportStore((s) => s.createOrReuseReport);
  const shareDiagnosisPdf = useReportStore((s) => s.shareDiagnosisPdf);
  const saveDiagnosisPdfToDevice = useReportStore(
    (s) => s.saveDiagnosisPdfToDevice
  );
  const busyReportId = useReportStore((s) => s.busyId);

  const diagnosis =
    history.find((item) => item.id === id) ||
    (currentDiagnosis?.id === id ? currentDiagnosis : null) ||
    null;

  useEffect(() => {
    if (!diagnosis && id) {
      syncFromFirebase();
    }
  }, [diagnosis, id, syncFromFirebase]);

  if (!diagnosis && (isSyncing || isLoading)) {
    return (
      <SafeArea style={styles.safeArea}>
        <Header showBack title={t('diagnosis:resultsTitle')} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.loadingLabel, { color: theme.colors.textSecondary }]}>
            Loading saved diagnosis & photos...
          </Text>
        </View>
      </SafeArea>
    );
  }

  if (!diagnosis) {
    return (
      <SafeArea style={styles.safeArea}>
        <Header showBack title={t('diagnosis:resultsTitle')} />
        <EmptyState
          actionTitle={t('common:back')}
          description="This diagnosis record is not available or has already been removed."
          icon="leaf-outline"
          title="Diagnosis Not Found"
          onAction={() =>
            router.canGoBack() ? router.back() : router.replace('/(tabs)' as any)
          }
        />
      </SafeArea>
    );
  }

  const isDeleting = deletingId === diagnosis.id;
  const pdfBusy = busyReportId === diagnosis.id;

  const handleSavePdf = async () => {
    try {
      await saveDiagnosisPdfToDevice(diagnosis, user);
    } catch (err: any) {
      Alert.alert(t('common:error'), err?.message || 'Unable to save PDF report.');
    }
  };

  const handleSharePdf = async () => {
    try {
      await shareDiagnosisPdf(diagnosis, user);
    } catch (err: any) {
      Alert.alert(t('common:error'), err?.message || 'Unable to share PDF report.');
    }
  };

  const handleOpenReport = async () => {
    setCurrentDiagnosis(diagnosis);
    try {
      await createOrReuseReport(diagnosis, user);
    } catch (err) {
      console.warn('Auto PDF generation notice:', err);
    }
    router.push('/reports' as any);
  };

  const handleOpenExplainability = () => {
    setCurrentDiagnosis(diagnosis);
    router.push('/explainability' as any);
  };

  const handleOpenRecommendations = () => {
    setCurrentDiagnosis(diagnosis);
    router.push(`/recommendations/${diagnosis.id}` as any);
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Diagnosis',
      'Delete this diagnosis from history, Firebase Firestore, and Cloudinary image storage?',
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await removeDiagnosis(diagnosis.id, diagnosis);
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/archive' as any);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        rightElement={
          <View style={styles.headerActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Share PDF report"
              disabled={pdfBusy}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              onPress={handleSharePdf}
            >
              {pdfBusy ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name="share-social-outline"
                  size={22}
                  color={theme.colors.primary}
                />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={isDeleting}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              onPress={handleDelete}
            >
              <Ionicons name="trash-outline" size={22} color={theme.colors.danger} />
            </TouchableOpacity>
          </View>
        }
        showBack
        subtitle={diagnosis.diseaseName}
        title={t('diagnosis:resultsTitle')}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ResultCard
          diagnosis={diagnosis}
          onOpenExplainability={handleOpenExplainability}
        />

        <View style={styles.buttonStack}>
          <View style={styles.pdfActionRow}>
            <Button
              icon={
                <Ionicons name="download-outline" size={18} color={theme.colors.primary} />
              }
              loading={pdfBusy}
              size="md"
              style={styles.pdfHalfBtn}
              title={t('reports:saveToDevice', { defaultValue: 'Save PDF' })}
              variant="outline"
              onPress={handleSavePdf}
            />
            <Button
              icon={<Ionicons name="share-social-outline" size={18} color="#FFFFFF" />}
              loading={pdfBusy}
              size="md"
              style={styles.pdfHalfBtn}
              title={t('reports:sharePdfShort', { defaultValue: 'Share PDF' })}
              variant="primary"
              onPress={handleSharePdf}
            />
          </View>

          <Button
            icon={<Ionicons name="color-filter-outline" size={20} color="#FFFFFF" />}
            size="lg"
            title={t('diagnosis:viewExplainability')}
            variant="primary"
            onPress={handleOpenExplainability}
          />

          <Button
            icon={<Ionicons name="medkit-outline" size={20} color="#FFFFFF" />}
            size="lg"
            title={t('diagnosis:treatmentTitle')}
            variant="secondary"
            onPress={handleOpenRecommendations}
          />

          <Button
            icon={<Ionicons name="document-text-outline" size={20} color="#FFFFFF" />}
            loading={pdfBusy}
            size="lg"
            title={t('diagnosis:generateReport')}
            variant="primary"
            onPress={handleOpenReport}
          />

          <Button
            icon={<Ionicons name="trash-outline" size={20} color="#FFFFFF" />}
            loading={isDeleting}
            size="lg"
            title="Delete Scan (Cloudinary & Firebase)"
            variant="danger"
            onPress={handleDelete}
          />
        </View>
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
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    padding: 24,
  },
  loadingLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  buttonStack: {
    marginTop: 18,
    gap: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  pdfActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pdfHalfBtn: {
    flex: 1,
  },
});
