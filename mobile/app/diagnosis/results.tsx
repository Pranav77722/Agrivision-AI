import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import { ResultCard } from '../../src/components/diagnosis/ResultCard';
import { Card } from '../../src/components/ui/Card';
import { Button } from '../../src/components/ui/Button';
import { EmptyState } from '../../src/components/common/EmptyState';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useAuthStore } from '../../src/store/authStore';
import { useReportStore } from '../../src/store/reportStore';
import { firebaseDbService } from '../../src/services/firebase';
import { useTheme } from '../../src/hooks/useTheme';

export default function DiagnosisResultsScreen() {
  const { t } = useTranslation(['diagnosis', 'common', 'recommendations', 'reports']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const currentDiagnosis = useDiagnosisStore((s) => s.currentDiagnosis);
  const deletingId = useDiagnosisStore((s) => s.deletingId);
  const removeDiagnosis = useDiagnosisStore((s) => s.removeDiagnosis);
  const createOrReuseReport = useReportStore((s) => s.createOrReuseReport);
  const shareDiagnosisPdf = useReportStore((s) => s.shareDiagnosisPdf);
  const saveDiagnosisPdfToDevice = useReportStore(
    (s) => s.saveDiagnosisPdfToDevice
  );
  const busyReportId = useReportStore((s) => s.busyId);

  const [saved, setSaved] = useState(true);
  const [savingFirebase, setSavingFirebase] = useState(false);
  const [creatingPdf, setCreatingPdf] = useState(false);

  if (!currentDiagnosis) {
    return (
      <SafeArea style={styles.safeArea}>
        <Header
          showBack
          title={t('diagnosis:resultsTitle')}
          onBack={() => router.replace('/(tabs)' as any)}
        />
        <EmptyState
          actionTitle="Scan Leaf"
          description="Capture or select a crop photo to view full AI diagnosis details."
          icon="scan-outline"
          title="No Active Diagnosis"
          onAction={() => router.replace('/(tabs)/diagnose' as any)}
        />
      </SafeArea>
    );
  }

  const handleSaveToFirebase = async () => {
    setSavingFirebase(true);
    const ok = await firebaseDbService.saveDiagnosis(currentDiagnosis);
    setSavingFirebase(false);
    if (ok) {
      setSaved(true);
      Alert.alert(t('common:success'), 'Diagnosis & cloud links synced to Firebase Firestore.');
    } else {
      Alert.alert(t('common:error'), 'Could not sync to Firebase right now. Saved locally on device.');
    }
  };

  const handleDeleteResult = () => {
    Alert.alert(
      'Delete Diagnosis',
      'Delete this diagnosis and its cloud images from Cloudinary and Firebase?',
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await removeDiagnosis(currentDiagnosis.id, currentDiagnosis);
            router.replace('/(tabs)' as any);
          },
        },
      ]
    );
  };

  const handleSavePdfToDevice = async () => {
    try {
      await saveDiagnosisPdfToDevice(currentDiagnosis, user);
    } catch (err: any) {
      Alert.alert(t('common:error'), err?.message || 'Unable to save PDF report.');
    }
  };

  const handleSharePdf = async () => {
    try {
      await shareDiagnosisPdf(currentDiagnosis, user);
    } catch (err: any) {
      Alert.alert(t('common:error'), err?.message || 'Unable to share PDF report.');
    }
  };

  const handleOpenPdfReports = async () => {
    setCreatingPdf(true);
    try {
      await createOrReuseReport(currentDiagnosis, user);
    } catch (err) {
      console.warn('Auto PDF creation notice:', err);
    } finally {
      setCreatingPdf(false);
    }
    router.push('/reports' as any);
  };

  const pdfBusy = creatingPdf || busyReportId === currentDiagnosis.id;

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        rightElement={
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
        }
        showBack
        subtitle={currentDiagnosis.diseaseName}
        title={t('diagnosis:resultsTitle')}
        onBack={() => router.replace('/(tabs)' as any)}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ResultCard
          diagnosis={currentDiagnosis}
          onOpenExplainability={() => router.push('/explainability' as any)}
        />

        {/* Deep Dive Action Navigation Cards */}
        <View style={styles.deepDiveGrid}>
          <Card
            subtitle="Grad-CAM heatmaps showing lesion hotspots"
            title={t('diagnosis:viewExplainability')}
            style={styles.actionCard}
            onPress={() => router.push('/explainability' as any)}
          >
            <View style={styles.cardRow}>
              <View style={[styles.iconCircle, { backgroundColor: '#FEE2E2' }]}>
                <Ionicons name="color-filter-outline" size={24} color="#DC2626" />
              </View>
              <Text style={[styles.arrowText, { color: theme.colors.primary }]}>
                {t('common:viewDetails')} →
              </Text>
            </View>
          </Card>

          <Card
            subtitle={currentDiagnosis.ensemble.models.map((m) => m.modelName).join(' • ')}
            title="ML Model Consensus"
            style={styles.actionCard}
            onPress={() => router.push('/ensemble' as any)}
          >
            <View style={styles.cardRow}>
              <View style={[styles.iconCircle, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="git-network-outline" size={24} color="#16A34A" />
              </View>
              <Text style={[styles.arrowText, { color: theme.colors.primary }]}>
                {t('common:viewDetails')} →
              </Text>
            </View>
          </Card>

          <Card
            subtitle="Leaf damage percentage & urgency classification"
            title="Severity Estimation"
            style={styles.actionCard}
            onPress={() => router.push('/severity' as any)}
          >
            <View style={styles.cardRow}>
              <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="pie-chart-outline" size={24} color="#D97706" />
              </View>
              <Text style={[styles.arrowText, { color: theme.colors.primary }]}>
                {t('common:viewDetails')} →
              </Text>
            </View>
          </Card>

          <Card
            subtitle="Organic, chemical sprays, and dosage instructions"
            title={t('diagnosis:treatmentTitle')}
            style={styles.actionCard}
            onPress={() => router.push(`/recommendations/${currentDiagnosis.id}` as any)}
          >
            <View style={styles.cardRow}>
              <View style={[styles.iconCircle, { backgroundColor: '#DBEAFE' }]}>
                <Ionicons name="medkit-outline" size={24} color="#2563EB" />
              </View>
              <Text style={[styles.arrowText, { color: theme.colors.primary }]}>
                {t('common:viewDetails')} →
              </Text>
            </View>
          </Card>
        </View>

        {/* Primary Screen Actions */}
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
              onPress={handleSavePdfToDevice}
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
            icon={<Ionicons name="document-text" size={20} color="#FFFFFF" />}
            loading={pdfBusy}
            size="lg"
            title={t('diagnosis:generateReport')}
            variant="secondary"
            onPress={handleOpenPdfReports}
          />

          <Button
            icon={
              <Ionicons
                name={saved ? 'cloud-done-outline' : 'cloud-upload-outline'}
                size={20}
                color={theme.colors.primary}
              />
            }
            loading={savingFirebase}
            size="lg"
            title={saved ? 'Sync Again to Firebase' : t('diagnosis:saveToHistory')}
            variant="outline"
            onPress={handleSaveToFirebase}
          />

          <Button
            icon={<Ionicons name="trash-outline" size={20} color="#FFFFFF" />}
            loading={deletingId === currentDiagnosis.id}
            size="lg"
            title="Delete Scan (Cloudinary & Firebase)"
            variant="danger"
            onPress={handleDeleteResult}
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
  deepDiveGrid: {
    marginVertical: 14,
    gap: 10,
  },
  actionCard: {
    paddingVertical: 12,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrowText: {
    fontSize: 13,
    fontWeight: '700',
  },
  buttonStack: {
    marginTop: 10,
    gap: 12,
  },
  pdfActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pdfHalfBtn: {
    flex: 1,
  },
});
