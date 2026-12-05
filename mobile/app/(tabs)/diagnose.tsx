import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { Card } from '../../src/components/ui/Card';
import { DiagnosisCard } from '../../src/components/diagnosis/DiagnosisCard';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useTheme } from '../../src/hooks/useTheme';
import { CropType } from '../../src/types';
import { pickImageFromGallery } from '../../src/utils/imageUtils';

const CROP_SPECIES: { id: CropType; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'auto', icon: 'sparkles-outline' },
  { id: 'tomato', icon: 'nutrition-outline' },
  { id: 'potato', icon: 'globe-outline' },
  { id: 'wheat', icon: 'leaf-outline' },
  { id: 'rice', icon: 'water-outline' },
  { id: 'maize', icon: 'sunny-outline' },
  { id: 'cotton', icon: 'cloud-outline' },
  { id: 'soybean', icon: 'flower-outline' },
  { id: 'sugarcane', icon: 'analytics-outline' },
  { id: 'pepper', icon: 'flame-outline' },
  { id: 'apple', icon: 'basket-outline' },
  { id: 'grape', icon: 'wine-outline' },
];

export default function DiagnoseTabScreen() {
  const { t } = useTranslation(['diagnosis', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const selectedCrop = useDiagnosisStore((s) => s.selectedCrop);
  const setSelectedCrop = useDiagnosisStore((s) => s.setSelectedCrop);
  const setCapturedImageUri = useDiagnosisStore((s) => s.setCapturedImageUri);
  const history = useDiagnosisStore((s) => s.history);
  const deletingId = useDiagnosisStore((s) => s.deletingId);
  const syncFromFirebase = useDiagnosisStore((s) => s.syncFromFirebase);
  const removeDiagnosis = useDiagnosisStore((s) => s.removeDiagnosis);
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncFromFirebase();
    setRefreshing(false);
  };

  const handlePickGallery = async () => {
    try {
      const result = await pickImageFromGallery();
      if (result) {
        setCapturedImageUri(result.uri);
        router.push('/diagnosis/preview' as any);
      }
    } catch {
      Alert.alert(t('common:error'), t('diagnosis:cameraPermission'));
    }
  };

  const handleOpenCamera = () => {
    router.push('/diagnosis/camera' as any);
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
        <Text style={[styles.screenTitle, { color: theme.colors.textPrimary }]}>
          {t('diagnosis:title')}
        </Text>
        <Text style={[styles.screenSubtitle, { color: theme.colors.textSecondary }]}>
          {t('diagnosis:subtitle')}
        </Text>
      </View>

      <Container
        refreshing={refreshing}
        withTabBarOffset
        onRefresh={onRefresh}
      >
        {/* Dual Side-by-Side Hero Capture Cards */}
        <View style={styles.captureGrid}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={[
              styles.captureTile,
              {
                backgroundColor: theme.colors.primary,
                borderColor: theme.colors.primary,
              },
              theme.shadows.md,
            ]}
            onPress={handleOpenCamera}
          >
            <View style={styles.captureIconCirclePrimary}>
              <Ionicons name="camera" size={26} color={theme.colors.primary} />
            </View>
            <Text style={styles.captureTitlePrimary}>{t('diagnosis:capturePhoto')}</Text>
            <Text style={styles.captureSubPrimary}>Live camera leaf scan</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.88}
            style={[
              styles.captureTile,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
              theme.shadows.sm,
            ]}
            onPress={handlePickGallery}
          >
            <View
              style={[
                styles.captureIconCircleOutline,
                { backgroundColor: theme.colors.primaryLight },
              ]}
            >
              <Ionicons name="images" size={26} color={theme.colors.primary} />
            </View>
            <Text style={[styles.captureTitleOutline, { color: theme.colors.textPrimary }]}>
              {t('diagnosis:selectGallery')}
            </Text>
            <Text style={[styles.captureSubOutline, { color: theme.colors.textSecondary }]}>
              Choose existing photo
            </Text>
          </TouchableOpacity>
        </View>

        {/* Crop Selector Horizontal Chips */}
        <View style={styles.cropSection}>
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            {t('diagnosis:selectCrop')}
          </Text>
          <ScrollView
            horizontal
            contentContainerStyle={styles.cropScroll}
            showsHorizontalScrollIndicator={false}
          >
            {CROP_SPECIES.map((crop) => {
              const isSelected = selectedCrop === crop.id;
              return (
                <TouchableOpacity
                  key={crop.id}
                  activeOpacity={0.8}
                  style={[
                    styles.cropChip,
                    {
                      backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                      borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                  onPress={() => setSelectedCrop(crop.id)}
                >
                  <Ionicons
                    name={crop.icon}
                    size={16}
                    color={isSelected ? '#FFFFFF' : theme.colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.cropChipText,
                      { color: isSelected ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}
                  >
                    {t(`diagnosis:crops.${crop.id}` as any, {
                      defaultValue: crop.id === 'auto' ? 'Auto Detect (ML)' : crop.id,
                    })}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Photography Tips Card */}
        <Card
          subtitle="Clear daylight close-ups give highest accuracy"
          title={t('diagnosis:tipsTitle')}
          style={styles.tipsCard}
        >
          <View style={styles.tipItem}>
            <Ionicons name="checkmark-circle" size={18} color={theme.colors.success} />
            <Text style={[styles.tipText, { color: theme.colors.textSecondary }]}>
              {t('diagnosis:tip1')}
            </Text>
          </View>
          <View style={styles.tipItem}>
            <Ionicons name="checkmark-circle" size={18} color={theme.colors.success} />
            <Text style={[styles.tipText, { color: theme.colors.textSecondary }]}>
              {t('diagnosis:tip2')}
            </Text>
          </View>
          <View style={styles.tipItem}>
            <Ionicons name="checkmark-circle" size={18} color={theme.colors.success} />
            <Text style={[styles.tipText, { color: theme.colors.textSecondary }]}>
              {t('diagnosis:tip3')}
            </Text>
          </View>
        </Card>

        {/* Recent Scans */}
        <View style={styles.recentSection}>
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            {t('dashboard:recentDiagnoses')}
          </Text>
          {history.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Ionicons name="leaf-outline" size={36} color={theme.colors.textMuted} />
              <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
                {t('dashboard:noDiagnosesYet')}
              </Text>
            </Card>
          ) : (
            history.map((record) => (
              <DiagnosisCard
                key={record.id}
                deleting={deletingId === record.id}
                item={record}
                onDelete={() =>
                  Alert.alert(
                    'Delete Scan',
                    `Delete "${record.diseaseName}" from Cloudinary and Firebase?`,
                    [
                      { text: t('common:cancel'), style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => removeDiagnosis(record.id, record),
                      },
                    ]
                  )
                }
                onPress={() => router.push(`/diagnosis/${record.id}` as any)}
              />
            ))
          )}
        </View>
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
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  screenSubtitle: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  captureGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  captureTile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    alignItems: 'flex-start',
    minHeight: 132,
  },
  captureIconCirclePrimary: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  captureTitlePrimary: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  captureSubPrimary: {
    color: '#DCFCE7',
    fontSize: 11.5,
    marginTop: 3,
  },
  captureIconCircleOutline: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  captureTitleOutline: {
    fontSize: 15,
    fontWeight: '800',
  },
  captureSubOutline: {
    fontSize: 11.5,
    marginTop: 3,
  },
  cropSection: {
    marginVertical: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  cropScroll: {
    gap: 8,
    paddingVertical: 4,
  },
  cropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1.2,
  },
  cropChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tipsCard: {
    marginVertical: 14,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
  },
  tipText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  recentSection: {
    marginTop: 8,
  },
  emptyCard: {
    alignItems: 'center',
    padding: 24,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
});
