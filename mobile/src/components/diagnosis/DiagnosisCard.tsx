import React, { useState } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { DiagnosisRecord } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../ui/Badge';
import { formatDate, formatConfidence } from '../../utils/formatters';
import { hasDistinctGradCam, resolveMediaUri } from '../../utils/imageUtils';

interface DiagnosisCardProps {
  item: DiagnosisRecord;
  onPress: () => void;
  onDelete?: () => void;
  deleting?: boolean;
}

export const DiagnosisCard: React.FC<DiagnosisCardProps> = ({
  item,
  onPress,
  onDelete,
  deleting = false,
}) => {
  const { t } = useTranslation('diagnosis');
  const theme = useTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const sevClass = item.severity?.severityClass || (item.isHealthy ? 'healthy' : 'moderate');
  const thumbUri = resolveMediaUri(
    item.imageUri || item.explainability?.originalImageUri || item.explainability?.heatmapUri
  );
  const hasHeatmap = hasDistinctGradCam(item);

  const getSeverityBadgeVariant = (sev: string) => {
    switch (sev) {
      case 'healthy':
      case 'mild':
        return 'success';
      case 'moderate':
        return 'warning';
      case 'severe':
      case 'critical':
        return 'danger';
      default:
        return 'info';
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
        theme.shadows.sm,
      ]}
      onPress={onPress}
    >
      <View style={styles.thumbWrap}>
        {thumbUri && !imageFailed ? (
          <Image
            source={{ uri: thumbUri }}
            style={styles.image}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View style={[styles.image, styles.placeholderImg, { backgroundColor: theme.colors.primaryLight }]}>
            <Ionicons name="leaf" size={28} color={theme.colors.primary} />
          </View>
        )}
        {hasHeatmap && (
          <View style={styles.gradCamMiniBadge}>
            <Ionicons name="color-filter" size={11} color="#FFFFFF" />
          </View>
        )}
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text
            numberOfLines={1}
            style={[styles.cropName, { color: theme.colors.primary }]}
          >
            {t(`crops.${item.crop}` as any, { defaultValue: item.crop }).toUpperCase()}
          </Text>
          <Badge
            label={sevClass.toUpperCase()}
            variant={getSeverityBadgeVariant(sevClass) as any}
          />
        </View>

        <Text
          numberOfLines={2}
          style={[styles.diseaseName, { color: theme.colors.textPrimary }]}
        >
          {item.diseaseName}
        </Text>

        <View style={styles.bottomRow}>
          <View style={styles.accuracyTag}>
            <Ionicons name="shield-checkmark" size={14} color={theme.colors.success} />
            <Text style={[styles.confidence, { color: theme.colors.textSecondary }]}>
              {formatConfidence(item.confidence)}
            </Text>
          </View>

          <Text style={[styles.date, { color: theme.colors.textMuted }]}>
            {formatDate(item.createdAt, 'dd MMM')}
          </Text>
        </View>
      </View>

      {onDelete ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Delete diagnosis"
          disabled={deleting}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[styles.deleteBtn, { backgroundColor: theme.colors.dangerLight }]}
          onPress={(e) => {
            e.stopPropagation?.();
            onDelete();
          }}
        >
          {deleting ? (
            <ActivityIndicator size="small" color={theme.colors.danger} />
          ) : (
            <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
          )}
        </TouchableOpacity>
      ) : (
        <Ionicons
          color={theme.colors.textMuted}
          name="chevron-forward"
          size={20}
          style={styles.chevron}
        />
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginVertical: 6,
  },
  thumbWrap: {
    position: 'relative',
  },
  image: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  gradCamMiniBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  placeholderImg: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  cropName: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  diseaseName: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    marginBottom: 6,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accuracyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  confidence: {
    fontSize: 12,
    fontWeight: '600',
  },
  date: {
    fontSize: 11,
  },
  chevron: {
    marginLeft: 8,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
});

export default DiagnosisCard;
