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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Header } from '../../src/components/layout/Header';
import { Card } from '../../src/components/ui/Card';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { EmptyState } from '../../src/components/common/EmptyState';
import {
  AnimatedTabPane,
  SlidingUnderline,
  useChipRects,
} from '../../src/components/common/TabTransition';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useAuthStore } from '../../src/store/authStore';
import { useReportStore } from '../../src/store/reportStore';
import { useTheme } from '../../src/hooks/useTheme';

type RecTab = 'organic' | 'chemical' | 'cultural' | 'safety';

export default function RecommendationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['recommendations', 'reports', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const history = useDiagnosisStore((s) => s.history);
  const currentDiagnosis = useDiagnosisStore((s) => s.currentDiagnosis);
  const shareDiagnosisPdf = useReportStore((s) => s.shareDiagnosisPdf);
  const saveDiagnosisPdfToDevice = useReportStore(
    (s) => s.saveDiagnosisPdfToDevice
  );
  const busyReportId = useReportStore((s) => s.busyId);
  const [activeTab, setActiveTab] = useState<RecTab>('organic');
  const [tabDirection, setTabDirection] = useState(0);
  const { chipRects, registerChipLayout } = useChipRects();

  const diagnosis =
    history.find((item) => item.id === id) || currentDiagnosis || null;

  if (!diagnosis) {
    return (
      <SafeArea style={styles.safeArea}>
        <Header showBack title={t('recommendations:title', { defaultValue: 'Treatment Plan' })} />
        <EmptyState
          actionTitle="Scan Leaf"
          description="Run a crop diagnosis to receive organic & chemical recommendations."
          icon="medkit-outline"
          title="No Treatment Plan Found"
          onAction={() => router.replace('/(tabs)/diagnose' as any)}
        />
      </SafeArea>
    );
  }

  const rec = diagnosis.recommendations;
  const pdfBusy = busyReportId === diagnosis.id;

  const handleShare = async () => {
    try {
      await shareDiagnosisPdf(diagnosis, user);
    } catch (e: any) {
      Alert.alert(t('common:error'), e?.message || 'Unable to create and share PDF.');
    }
  };

  const handleSavePdf = async () => {
    try {
      await saveDiagnosisPdfToDevice(diagnosis, user);
    } catch (e: any) {
      Alert.alert(t('common:error'), e?.message || 'Unable to save PDF report.');
    }
  };

  const tabs: { id: RecTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: 'organic', label: t('recommendations:tabs.organic'), icon: 'leaf-outline' },
    { id: 'chemical', label: t('recommendations:tabs.chemical'), icon: 'flask-outline' },
    { id: 'cultural', label: t('recommendations:tabs.cultural'), icon: 'construct-outline' },
    { id: 'safety', label: t('recommendations:tabs.safety'), icon: 'shield-outline' },
  ];

  const handleSelectTab = (nextTab: RecTab) => {
    if (nextTab === activeTab) return;
    const prevIdx = tabs.findIndex((item) => item.id === activeTab);
    const nextIdx = tabs.findIndex((item) => item.id === nextTab);
    setTabDirection(nextIdx >= prevIdx ? 1 : -1);
    setActiveTab(nextTab);
  };

  return (
    <SafeArea style={styles.safeArea}>
      <Header
        rightElement={
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Share PDF report"
            disabled={pdfBusy}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={handleShare}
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
        subtitle={diagnosis.diseaseName}
        title={t('recommendations:title')}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Prescription Overview Card */}
        <Card
          subtitle={t('recommendations:subtitle')}
          title={diagnosis.diseaseName}
          style={styles.heroCard}
        >
          <View style={styles.dosageRow}>
            <View>
              <Text style={[styles.metaLabel, { color: theme.colors.textSecondary }]}>
                {t('recommendations:dosage')}
              </Text>
              <Text style={[styles.metaVal, { color: theme.colors.textPrimary }]}>
                {rec.dosage}
              </Text>
            </View>

            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.metaLabel, { color: theme.colors.textSecondary }]}>
                Spray Interval
              </Text>
              <Badge label={`Every ${rec.intervalDays} Days`} variant="info" />
            </View>
          </View>
        </Card>

        {/* Segmented Tab Bar */}
        <ScrollView horizontal contentContainerStyle={styles.tabScroll} showsHorizontalScrollIndicator={false}>
          <View style={styles.tabTrackRow}>
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                  activeOpacity={0.8}
                  style={[
                    styles.tabChip,
                    {
                      backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                      borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                  onLayout={registerChipLayout(tab.id)}
                  onPress={() => handleSelectTab(tab.id)}
                >
                  <Ionicons
                    name={tab.icon}
                    size={16}
                    color={isSelected ? '#FFFFFF' : theme.colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.tabChipText,
                      { color: isSelected ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <SlidingUnderline
              activeRect={chipRects[activeTab]}
              bottomOffset={4}
              color={theme.colors.primary}
              height={3}
            />
          </View>
        </ScrollView>

        {/* Tab Content Display */}
        <AnimatedTabPane direction={tabDirection} paneKey={activeTab}>
          {activeTab === 'organic' && (
            <Card title={t('recommendations:organicHeader')} style={styles.contentCard}>
              {rec.organic.map((item, idx) => (
                <View key={idx} style={styles.listItem}>
                  <Ionicons name="leaf" size={18} color={theme.colors.success} />
                  <Text style={[styles.itemText, { color: theme.colors.textPrimary }]}>{item}</Text>
                </View>
              ))}
            </Card>
          )}

          {activeTab === 'chemical' && (
            <Card title={t('recommendations:chemicalHeader')} style={styles.contentCard}>
              {rec.chemical.map((item, idx) => (
                <View key={idx} style={styles.listItem}>
                  <Ionicons name="flask" size={18} color={theme.colors.danger} />
                  <Text style={[styles.itemText, { color: theme.colors.textPrimary }]}>{item}</Text>
                </View>
              ))}
            </Card>
          )}

          {activeTab === 'cultural' && (
            <Card title={t('recommendations:culturalHeader')} style={styles.contentCard}>
              {rec.cultural.map((item, idx) => (
                <View key={idx} style={styles.listItem}>
                  <Ionicons name="hand-left" size={18} color={theme.colors.warning} />
                  <Text style={[styles.itemText, { color: theme.colors.textPrimary }]}>{item}</Text>
                </View>
              ))}
            </Card>
          )}

          {activeTab === 'safety' && (
            <Card title={t('recommendations:safetyHeader')} style={styles.contentCard}>
              <View style={styles.listItem}>
                <Ionicons name="shield-checkmark" size={18} color={theme.colors.primary} />
                <Text style={[styles.itemText, { color: theme.colors.textPrimary }]}>
                  {t('recommendations:wearMask')}
                </Text>
              </View>
              <View style={styles.listItem}>
                <Ionicons name="sunny" size={18} color={theme.colors.warning} />
                <Text style={[styles.itemText, { color: theme.colors.textPrimary }]}>
                  {t('recommendations:morningOrEvening')}
                </Text>
              </View>
              {rec.safety.map((item, idx) => (
                <View key={idx} style={styles.listItem}>
                  <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
                  <Text style={[styles.itemText, { color: theme.colors.textPrimary }]}>{item}</Text>
                </View>
              ))}
            </Card>
          )}
        </AnimatedTabPane>

        {/* Share & Save PDF Actions */}
        <View style={styles.pdfActionRow}>
          <Button
            icon={
              <Ionicons name="download-outline" size={18} color={theme.colors.primary} />
            }
            loading={pdfBusy}
            size="lg"
            style={styles.pdfBtn}
            title={t('reports:saveToDevice', { defaultValue: 'Save PDF' })}
            variant="outline"
            onPress={handleSavePdf}
          />
          <Button
            icon={<Ionicons name="share-social-outline" size={18} color="#FFFFFF" />}
            loading={pdfBusy}
            size="lg"
            style={styles.pdfBtn}
            title={t('reports:sharePdfShort', { defaultValue: 'Share PDF' })}
            variant="primary"
            onPress={handleShare}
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
  heroCard: {
    marginBottom: 16,
  },
  dosageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  metaLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  metaVal: {
    fontSize: 15,
    fontWeight: '700',
  },
  tabScroll: {
    paddingBottom: 6,
  },
  tabTrackRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 7,
    position: 'relative',
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1.2,
  },
  tabChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  contentCard: {
    marginVertical: 8,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  itemText: {
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
  },
  pdfActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  pdfBtn: {
    flex: 1,
  },
});

