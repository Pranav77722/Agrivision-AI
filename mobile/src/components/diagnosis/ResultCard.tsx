import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { DiagnosisRecord } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { ProgressBar } from '../ui/ProgressBar';
import { formatConfidence } from '../../utils/formatters';

interface ResultCardProps {
  diagnosis: DiagnosisRecord;
}

export const ResultCard: React.FC<ResultCardProps> = ({ diagnosis }) => {
  const { t } = useTranslation('diagnosis');
  const theme = useTheme();

  const severityVariant =
    diagnosis.severity.severityClass === 'healthy' || diagnosis.severity.severityClass === 'mild'
      ? 'success'
      : diagnosis.severity.severityClass === 'moderate'
      ? 'warning'
      : 'danger';

  const confidencePercent =
    diagnosis.confidence <= 1 ? diagnosis.confidence * 100 : diagnosis.confidence;

  const primaryTreatment =
    diagnosis.recommendations?.chemical?.[0] ||
    diagnosis.recommendations?.organic?.[0] ||
    '';

  return (
    <Card style={styles.card}>
      <View style={styles.imageContainer}>
        <Image source={{ uri: diagnosis.imageUri }} style={styles.image} />
        <View style={styles.badgeOverlay}>
          <Badge
            label={diagnosis.severity.severityClass.toUpperCase()}
            variant={severityVariant}
          />
        </View>
      </View>

      <View style={styles.details}>
        <Text style={[styles.cropLabel, { color: theme.colors.primary }]}>
          {t(`crops.${diagnosis.crop}` as any, { defaultValue: diagnosis.crop }).toUpperCase()}
        </Text>
        <Text style={[styles.diseaseTitle, { color: theme.colors.textPrimary }]}>
          {diagnosis.diseaseName}
        </Text>

        {Boolean(diagnosis.pathogen && diagnosis.pathogen.toLowerCase() !== 'none') && (
          <Text style={[styles.pathogenText, { color: theme.colors.textSecondary }]}>
            Pathogen: {diagnosis.pathogen}
          </Text>
        )}

        <View style={styles.confidenceSection}>
          <View style={styles.confidenceRow}>
            <Text style={[styles.confidenceLabel, { color: theme.colors.textSecondary }]}>
              {t('confidence', { defaultValue: 'ML Confidence' })}
            </Text>
            <Text style={[styles.confidenceValue, { color: theme.colors.primary }]}>
              {formatConfidence(confidencePercent)}
            </Text>
          </View>
          <ProgressBar
            color={diagnosis.isHealthy ? theme.colors.success : theme.colors.secondary}
            height={8}
            progress={confidencePercent}
          />
        </View>

        <View
          style={[
            styles.metricsStrip,
            {
              backgroundColor: theme.isDark ? '#0F172A' : '#F8FAFC',
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.metricCell}>
            <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>
              Affected Area
            </Text>
            <Text
              style={[
                styles.metricValue,
                { color: diagnosis.isHealthy ? theme.colors.success : theme.colors.danger },
              ]}
            >
              {diagnosis.severity.diseasedAreaPercent}%
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: theme.colors.border }]} />
          <View style={styles.metricCell}>
            <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>
              Action Window
            </Text>
            <Text numberOfLines={1} style={[styles.metricValue, { color: theme.colors.textPrimary }]}>
              {diagnosis.severity.urgencyWindow}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionHeader, { color: theme.colors.textPrimary }]}>
            {t('symptomsTitle')}
          </Text>
          {diagnosis.symptoms.map((symptom, index) => (
            <View key={index} style={styles.bulletRow}>
              <Ionicons name="ellipse" size={6} color={theme.colors.warning} style={styles.bulletIcon} />
              <Text style={[styles.symptomText, { color: theme.colors.textSecondary }]}>
                {symptom}
              </Text>
            </View>
          ))}
        </View>

        {Boolean(primaryTreatment) && (
          <View
            style={[
              styles.treatmentBox,
              {
                backgroundColor: theme.isDark ? '#052E16' : '#F0FDF4',
                borderColor: theme.isDark ? '#166534' : '#BBF7D0',
              },
            ]}
          >
            <Text style={[styles.treatmentLabel, { color: theme.colors.primary }]}>
              Recommended Action ({diagnosis.recommendations.dosage})
            </Text>
            <Text style={[styles.treatmentText, { color: theme.colors.textPrimary }]}>
              {primaryTreatment}
            </Text>
          </View>
        )}
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 0,
    overflow: 'hidden',
  },
  imageContainer: {
    width: '100%',
    height: 220,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  badgeOverlay: {
    position: 'absolute',
    top: 14,
    right: 14,
  },
  details: {
    padding: 16,
  },
  cropLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  diseaseTitle: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    marginBottom: 4,
  },
  pathogenText: {
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 12,
  },
  confidenceSection: {
    marginTop: 6,
    marginBottom: 14,
  },
  confidenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  confidenceLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  confidenceValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  metricCell: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    height: 28,
    marginHorizontal: 10,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    marginTop: 4,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  bulletIcon: {
    marginTop: 6,
    marginRight: 8,
  },
  symptomText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  treatmentBox: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  treatmentLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  treatmentText: {
    fontSize: 13,
    lineHeight: 18,
  },
});

export default ResultCard;
