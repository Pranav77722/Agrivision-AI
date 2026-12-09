import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Modal } from '../ui/Modal';
import { useLanguage } from '../../hooks/useLanguage';
import { useTheme } from '../../hooks/useTheme';
import { SupportedLanguage } from '../../i18n';

interface LanguageSelectorProps {
  compact?: boolean;
  variant?: 'pill' | 'segmented' | 'full';
  style?: ViewStyle;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  compact = false,
  variant,
  style,
}) => {
  const { currentLanguage, setLanguage, supportedLanguages } = useLanguage();
  const theme = useTheme();
  const [modalVisible, setModalVisible] = useState(false);

  const activeLangObj = supportedLanguages.find((l) => l.code === currentLanguage);

  const isPill = variant === 'pill' || (compact && variant !== 'full');

  const languageDetails: Record<
    SupportedLanguage,
    { badge: string; tag: string; description: string }
  > = {
    mr: {
      badge: 'मराठी',
      tag: 'महाराष्ट्र',
      description: 'शेतकऱ्यांसाठी सर्व सल्ले, रोग निदान व हवामान माहिती',
    },
    hi: {
      badge: 'हिंदी',
      tag: 'भारत',
      description: 'भारतीय किसानों के लिए फसल सलाह एवं कीट निदान',
    },
    en: {
      badge: 'EN',
      tag: 'Global',
      description: 'Smart agricultural advisory & scientific reports',
    },
  };

  const handleSelectLanguage = (code: SupportedLanguage) => {
    setLanguage(code);
    setModalVisible(false);
  };

  // 1. Compact Pill Trigger with Modal (for headers / top bar)
  if (isPill) {
    return (
      <>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Change language"
          activeOpacity={0.75}
          style={[
            styles.triggerPill,
            {
              backgroundColor: theme.isDark ? '#182B22' : '#EAF7EB',
              borderColor: theme.colors.border,
            },
            style,
          ]}
          onPress={() => setModalVisible(true)}
        >
          <Ionicons name="globe-outline" size={14} color={theme.colors.primary} />
          <Text style={[styles.triggerText, { color: theme.colors.primary }]}>
            {activeLangObj?.code === 'en' ? 'EN' : activeLangObj?.nativeName || 'EN'}
          </Text>
          <Ionicons name="chevron-down" size={12} color={theme.colors.primary} />
        </TouchableOpacity>

        {/* Modal Sheet for Language Selection */}
        <Modal
          icon="language"
          maxWidth={400}
          subtitle="Choose your preferred app language"
          title="भाषा निवडा / Select Language"
          variant="center"
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
        >
          {/* Language Options */}
          <View style={styles.optionsList}>
            {supportedLanguages.map((lang) => {
              const isSelected = currentLanguage === lang.code;
              const details = languageDetails[lang.code as SupportedLanguage];

              return (
                <TouchableOpacity
                  key={lang.code}
                  activeOpacity={0.75}
                  style={[
                    styles.optionCard,
                    {
                      backgroundColor: isSelected
                        ? (theme.isDark ? '#0B2918' : '#E8F3EC')
                        : theme.colors.surfaceElevated,
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.border,
                      borderWidth: isSelected ? 1.8 : 1,
                    },
                  ]}
                  onPress={() => handleSelectLanguage(lang.code as SupportedLanguage)}
                >
                  <View style={styles.optionLeft}>
                    <View
                      style={[
                        styles.langBadge,
                        {
                          backgroundColor: isSelected
                            ? theme.colors.primary
                            : (theme.isDark ? '#21392C' : '#E2ECE5'),
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.langBadgeText,
                          {
                            color: isSelected
                              ? '#FFFFFF'
                              : theme.colors.textPrimary,
                          },
                        ]}
                      >
                        {details.badge}
                      </Text>
                    </View>

                    <View style={styles.optionInfo}>
                      <View style={styles.nameRow}>
                        <Text
                          style={[
                            styles.optionNativeName,
                            {
                              color: isSelected
                                ? theme.colors.primary
                                : theme.colors.textPrimary,
                            },
                          ]}
                        >
                          {lang.nativeName}
                        </Text>
                        <View
                          style={[
                            styles.tagBadge,
                            {
                              backgroundColor: isSelected
                                ? (theme.isDark ? 'rgba(34, 197, 94, 0.16)' : 'rgba(20, 83, 45, 0.12)')
                                : (theme.isDark ? 'rgba(157, 180, 165, 0.12)' : 'rgba(83, 103, 89, 0.1)'),
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.tagText,
                              {
                                color: isSelected
                                  ? theme.colors.primary
                                  : theme.colors.textSecondary,
                              },
                            ]}
                          >
                            {details.tag}
                          </Text>
                        </View>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.optionDesc,
                          { color: theme.colors.textSecondary },
                        ]}
                      >
                        {details.description}
                      </Text>
                    </View>
                  </View>

                  <Ionicons
                    name={
                      isSelected
                        ? 'checkmark-circle'
                        : 'ellipse-outline'
                    }
                    size={22}
                    color={
                      isSelected
                        ? theme.colors.primary
                        : theme.colors.textMuted
                    }
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </Modal>
      </>
    );
  }

  // 2. Full Row View (for Profile & Settings)
  return (
    <View
      style={[
        styles.fullContainer,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
        style,
      ]}
    >
      {supportedLanguages.map((lang, idx) => {
        const isSelected = currentLanguage === lang.code;
        const details = languageDetails[lang.code as SupportedLanguage];
        const isLast = idx === supportedLanguages.length - 1;

        return (
          <TouchableOpacity
            key={lang.code}
            activeOpacity={0.7}
            style={[
              styles.fullRow,
              {
                borderBottomColor: theme.colors.border,
                borderBottomWidth: isLast ? 0 : 1,
                backgroundColor: isSelected
                  ? theme.colors.primaryLight
                  : 'transparent',
              },
            ]}
            onPress={() => setLanguage(lang.code as SupportedLanguage)}
          >
            <View style={styles.optionLeft}>
              <View
                style={[
                  styles.langBadge,
                  {
                    backgroundColor: isSelected
                      ? theme.colors.primary
                      : theme.isDark
                      ? '#21392C'
                      : '#E2ECE5',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.langBadgeText,
                    {
                      color: isSelected
                        ? '#FFFFFF'
                        : theme.colors.textPrimary,
                    },
                  ]}
                >
                  {details.badge}
                </Text>
              </View>

              <View style={styles.optionInfo}>
                <Text
                  style={[
                    styles.optionNativeName,
                    {
                      color: isSelected
                        ? theme.colors.primary
                        : theme.colors.textPrimary,
                    },
                  ]}
                >
                  {lang.nativeName} ({lang.label})
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.optionDesc, { color: theme.colors.textSecondary }]}
                >
                  {details.description}
                </Text>
              </View>
            </View>

            {isSelected ? (
              <Ionicons
                name="checkmark-circle"
                size={24}
                color={theme.colors.primary}
              />
            ) : (
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.colors.textMuted}
              />
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  // Trigger Pill
  triggerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    gap: 4,
    paddingHorizontal: 9,
    borderRadius: 16,
    borderWidth: 1,
  },
  triggerText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Options List
  optionsList: {
    paddingHorizontal: 18,
    paddingTop: 16,
    gap: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 16,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  langBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  langBadgeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  optionInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionNativeName: {
    fontSize: 15,
    fontWeight: '700',
  },
  tagBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  optionDesc: {
    fontSize: 11.5,
    marginTop: 3,
    lineHeight: 16,
  },

  // Full Row Container
  fullContainer: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  fullRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
});

export default LanguageSelector;
