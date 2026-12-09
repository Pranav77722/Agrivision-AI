import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  Pressable,
  Platform,
} from 'react-native';
import { ScrollView as HorizontalScrollView } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { DiagnosisCard } from '../../src/components/diagnosis/DiagnosisCard';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useTheme } from '../../src/hooks/useTheme';
import { usePressScale } from '../../src/hooks/usePressScale';
import { AppTheme } from '../../src/theme';
import { CropType } from '../../src/types';
import { pickImageFromGallery } from '../../src/utils/imageUtils';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const CROP_SPECIES: {
  id: CropType;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  { id: 'auto', icon: 'shimmer' },
  { id: 'tomato', icon: 'sprout' },
  { id: 'potato', icon: 'peanut' },
  { id: 'maize', icon: 'corn' },
  { id: 'rice', icon: 'rice' },
  { id: 'cotton', icon: 'flower' },
  { id: 'wheat', icon: 'barley' },
  { id: 'soybean', icon: 'seed' },
  { id: 'sugarcane', icon: 'grass' },
  { id: 'pepper', icon: 'chili-mild' },
  { id: 'apple', icon: 'food-apple' },
  { id: 'grape', icon: 'fruit-grapes' },
];

interface CropChipProps {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  selected: boolean;
  comingSoon?: boolean;
  comingSoonLabel?: string;
  theme: AppTheme;
  onPress: () => void;
}

/** Interactive botanical pill chip for selecting target crop species. */
const CropSpeciesChip: React.FC<CropChipProps> = ({
  label,
  icon,
  selected,
  comingSoon = false,
  comingSoonLabel,
  theme,
  onPress,
}) => {
  const { animatedStyle, onPressInHandler, onPressOutHandler } = usePressScale(
    0.94,
    comingSoon
  );

  const isActive = selected && !comingSoon;
  const activeBg = theme.isDark ? theme.colors.primary : '#14532D';
  const inactiveBg = comingSoon
    ? theme.isDark
      ? '#0F2217'
      : '#F1F5F2'
    : theme.isDark
    ? theme.colors.surface
    : '#FFFFFF';
  const inactiveBorder = theme.isDark ? theme.colors.border : '#DCE6DF';
  const inactiveText = comingSoon
    ? theme.colors.textMuted
    : theme.isDark
    ? theme.colors.textPrimary
    : '#1E2923';
  const inactiveIcon = comingSoon
    ? theme.colors.textMuted
    : theme.isDark
    ? theme.colors.secondary
    : '#14532D';

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive, disabled: comingSoon }}
      disabled={comingSoon}
      style={[
        styles.cropChip,
        {
          backgroundColor: isActive ? activeBg : inactiveBg,
          borderColor: isActive ? activeBg : inactiveBorder,
        },
        comingSoon && styles.cropChipComingSoon,
        isActive && styles.softCardShadow,
        animatedStyle,
      ]}
      onPress={onPress}
      onPressIn={onPressInHandler}
      onPressOut={onPressOutHandler}
    >
      <MaterialCommunityIcons
        color={isActive ? '#FFFFFF' : inactiveIcon}
        name={icon}
        size={17}
      />
      <Text
        style={[
          styles.cropChipText,
          { color: isActive ? '#FFFFFF' : inactiveText },
        ]}
      >
        {label}
      </Text>
      {comingSoon && comingSoonLabel && (
        <View
          style={[
            styles.comingSoonPill,
            {
              backgroundColor: theme.isDark ? '#451A03' : '#FEF6DF',
              borderColor: theme.isDark ? '#78350F' : '#FDE68A',
            },
          ]}
        >
          <Text
            style={[
              styles.comingSoonText,
              { color: theme.isDark ? '#FBBF24' : '#B45309' },
            ]}
          >
            {comingSoonLabel}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
};

interface TipsStripProps {
  title: string;
  tips: { icon: keyof typeof Ionicons.glyphMap; text: string }[];
  theme: AppTheme;
}

/** Compact horizontal tip banner strip keeping diagnostic best practices visible without vertical bloat. */
const TipsStrip: React.FC<TipsStripProps> = ({ title, tips, theme }) => {
  return (
    <View style={styles.tipsSection}>
      <View style={styles.tipsTitleRow}>
        <Ionicons
          color={theme.isDark ? '#4ADE80' : '#14532D'}
          name="bulb-outline"
          size={15}
        />
        <Text
          style={[
            styles.tipsSectionTitle,
            { color: theme.isDark ? theme.colors.textPrimary : '#18241C' },
          ]}
        >
          {title}
        </Text>
      </View>

      <HorizontalScrollView
        horizontal
        contentContainerStyle={styles.tipsScroll}
        showsHorizontalScrollIndicator={false}
      >
        {tips.map((tip, idx) => (
          <View
            key={idx}
            style={[
              styles.tipPillCard,
              {
                backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC',
                borderColor: theme.isDark ? '#244A34' : '#CEE2D5',
              },
            ]}
          >
            <View
              style={[
                styles.tipIconBadge,
                { backgroundColor: theme.isDark ? '#14532D' : '#FFFFFF' },
              ]}
            >
              <Ionicons
                color={theme.isDark ? '#4ADE80' : '#14532D'}
                name={tip.icon}
                size={15}
              />
            </View>
            <Text
              numberOfLines={2}
              style={[
                styles.tipText,
                { color: theme.isDark ? theme.colors.textSecondary : '#223B2C' },
              ]}
            >
              {tip.text}
            </Text>
          </View>
        ))}
      </HorizontalScrollView>
    </View>
  );
};

export default function DiagnoseTabScreen() {
  const { t } = useTranslation(['diagnosis', 'common', 'dashboard']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const selectedCrop = useDiagnosisStore((s) => s.selectedCrop);
  const setSelectedCrop = useDiagnosisStore((s) => s.setSelectedCrop);
  const setCapturedImageUri = useDiagnosisStore((s) => s.setCapturedImageUri);
  const history = useDiagnosisStore((s) => s.history);
  const deletingId = useDiagnosisStore((s) => s.deletingId);
  const syncFromFirebase = useDiagnosisStore((s) => s.syncFromFirebase);
  const removeDiagnosis = useDiagnosisStore((s) => s.removeDiagnosis);
  const [refreshing, setRefreshing] = React.useState(false);

  const {
    animatedStyle: heroPressStyle,
    onPressInHandler: onHeroPressIn,
    onPressOutHandler: onHeroPressOut,
  } = usePressScale(0.985);

  const {
    animatedStyle: galleryPressStyle,
    onPressInHandler: onGalleryPressIn,
    onPressOutHandler: onGalleryPressOut,
  } = usePressScale(0.985);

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

  const screenBg = theme.isDark ? theme.colors.background : '#F7F9F7';
  const cardSurface = theme.isDark ? theme.colors.surface : '#FFFFFF';
  const subtleBorder = theme.isDark ? theme.colors.border : '#DCE6DF';
  const headingColor = theme.isDark ? theme.colors.textPrimary : '#18241C';
  const subtextColor = theme.isDark ? theme.colors.textSecondary : '#536759';

  return (
    <SafeArea style={{ ...styles.safeArea, backgroundColor: screenBg }}>
      {/* Clean Compact Header */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: cardSurface,
            borderBottomColor: subtleBorder,
          },
        ]}
      >
        <View style={styles.headerTextCol}>
          <Text numberOfLines={1} style={[styles.screenTitle, { color: headingColor }]}>
            {t('diagnosis:title')}
          </Text>
          <Text numberOfLines={2} style={[styles.screenSubtitle, { color: subtextColor }]}>
            {t('diagnosis:subtitle')}
          </Text>
        </View>
        <ThemeToggle size="sm" />
      </View>

      <Container
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 116, 128),
        }}
        refreshing={refreshing}
        style={{ backgroundColor: screenBg }}
        withTabBarOffset
        onRefresh={onRefresh}
      >
        {/* Primary Action Area: Full-Width Hero Camera Card + Sleek Secondary Gallery Action */}
        <View style={styles.primaryActionsWrap}>
          <AnimatedPressable
            accessibilityRole="button"
            style={[styles.heroCard, styles.softCardShadow, heroPressStyle]}
            onPress={handleOpenCamera}
            onPressIn={onHeroPressIn}
            onPressOut={onHeroPressOut}
          >
            <View pointerEvents="none" style={styles.heroAccentOrb} />
            <View pointerEvents="none" style={styles.heroBottomShade} />

            <View style={styles.heroLeftCol}>
              <View style={styles.heroBadge}>
                <Ionicons name="scan-outline" size={12} color="#86EFAC" />
                <Text style={styles.heroBadgeText}>133-CLASS ML</Text>
              </View>
              <Text style={styles.heroTitle}>{t('diagnosis:capturePhoto')}</Text>
              <Text style={styles.heroSub}>
                {t('diagnosis:positionLeafGuide', {
                  defaultValue: 'Position the leaf in the center frame',
                })}
              </Text>
              <View style={styles.heroCtaPill}>
                <Ionicons name="camera" size={15} color="#14532D" />
                <Text style={styles.heroCtaText}>Live camera leaf scan</Text>
                <Ionicons name="arrow-forward" size={14} color="#14532D" />
              </View>
            </View>

            {/* Clean Viewfinder Graphic */}
            <View pointerEvents="none" style={styles.viewfinderBox}>
              <View style={[styles.vfCorner, styles.vfTopLeft]} />
              <View style={[styles.vfCorner, styles.vfTopRight]} />
              <View style={[styles.vfCorner, styles.vfBottomLeft]} />
              <View style={[styles.vfCorner, styles.vfBottomRight]} />
              <View style={styles.vfReticle}>
                <Ionicons name="leaf-outline" size={24} color="#BBF7D0" />
              </View>
            </View>
          </AnimatedPressable>

          {/* Compact Secondary Gallery Tile */}
          <AnimatedPressable
            accessibilityRole="button"
            style={[
              styles.galleryBar,
              {
                backgroundColor: cardSurface,
                borderColor: subtleBorder,
              },
              styles.softCardShadow,
              galleryPressStyle,
            ]}
            onPress={handlePickGallery}
            onPressIn={onGalleryPressIn}
            onPressOut={onGalleryPressOut}
          >
            <View
              style={[
                styles.galleryIconBox,
                { backgroundColor: theme.isDark ? '#0E2919' : '#E8F3EC' },
              ]}
            >
              <Ionicons
                color={theme.isDark ? '#4ADE80' : '#14532D'}
                name="images-outline"
                size={20}
              />
            </View>
            <View style={styles.galleryTextCol}>
              <Text style={[styles.galleryTitle, { color: headingColor }]}>
                {t('diagnosis:selectGallery')}
              </Text>
              <Text style={[styles.gallerySub, { color: subtextColor }]}>
                Choose existing photo
              </Text>
            </View>
            <View
              style={[
                styles.galleryChevronCircle,
                { backgroundColor: theme.isDark ? theme.colors.surfaceElevated : '#F7F9F7' },
              ]}
            >
              <Ionicons color={subtextColor} name="chevron-forward" size={16} />
            </View>
          </AnimatedPressable>
        </View>

        {/* Select Crop Species Horizontal Pill Chips */}
        <View style={styles.cropSection}>
          <Text style={[styles.sectionTitle, { color: headingColor }]}>
            {t('diagnosis:selectCrop')}
          </Text>
          <HorizontalScrollView
            horizontal
            contentContainerStyle={styles.cropScroll}
            showsHorizontalScrollIndicator={false}
          >
            {CROP_SPECIES.map((crop) => (
              <CropSpeciesChip
                key={crop.id}
                comingSoon={crop.id === 'auto'}
                comingSoonLabel={t('diagnosis:comingSoon', { defaultValue: 'Coming Soon' })}
                icon={crop.icon}
                label={t(`diagnosis:crops.${crop.id}` as any, {
                  defaultValue: crop.id === 'auto' ? 'Auto Detect (ML)' : crop.id,
                })}
                selected={selectedCrop === crop.id}
                theme={theme}
                onPress={() => {
                  if (crop.id !== 'auto') setSelectedCrop(crop.id);
                }}
              />
            ))}
          </HorizontalScrollView>
        </View>

        {/* Compact Horizontal Tips Strip */}
        <TipsStrip
          theme={theme}
          tips={[
            { icon: 'sunny-outline', text: t('diagnosis:tip1') },
            { icon: 'contrast-outline', text: t('diagnosis:tip2') },
            { icon: 'locate-outline', text: t('diagnosis:tip3') },
          ]}
          title={t('diagnosis:tipsTitle')}
        />

        {/* Recent Crop Scans Section */}
        <View style={styles.recentSection}>
          <Text style={[styles.sectionTitle, { color: headingColor }]}>
            {t('dashboard:recentDiagnoses')}
          </Text>
          {history.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC',
                  borderColor: theme.isDark ? '#27523A' : '#B7D6C2',
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: theme.isDark ? '#14532D' : '#FFFFFF' },
                ]}
              >
                <Ionicons
                  color={theme.isDark ? '#4ADE80' : '#14532D'}
                  name="leaf-outline"
                  size={24}
                />
              </View>
              <Text style={[styles.emptyText, { color: subtextColor }]}>
                {t('dashboard:noDiagnosesYet')}
              </Text>
            </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  screenTitle: {
    fontSize: 19.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 16.5,
  },
  softCardShadow: {
    ...Platform.select({
      ios: {
        shadowColor: '#0E2914',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  primaryActionsWrap: {
    gap: 10,
    marginBottom: 14,
  },
  heroCard: {
    borderRadius: 20,
    backgroundColor: '#14532D',
    overflow: 'hidden',
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    borderWidth: 1,
    borderColor: '#1E6B3C',
    position: 'relative',
  },
  heroAccentOrb: {
    position: 'absolute',
    top: -42,
    right: -28,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
  },
  heroBottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '44%',
    backgroundColor: 'rgba(7, 36, 18, 0.24)',
  },
  heroLeftCol: {
    flex: 1,
    alignItems: 'flex-start',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    marginBottom: 8,
  },
  heroBadgeText: {
    color: '#DCFCE7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSub: {
    color: '#DCFCE7',
    fontSize: 12.5,
    lineHeight: 17.5,
    marginTop: 4,
    marginBottom: 12,
  },
  heroCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  heroCtaText: {
    color: '#14532D',
    fontSize: 12.5,
    fontWeight: '800',
  },
  viewfinderBox: {
    width: 78,
    height: 78,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  vfCorner: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderColor: '#86EFAC',
  },
  vfTopLeft: {
    top: 9,
    left: 9,
    borderTopWidth: 2.2,
    borderLeftWidth: 2.2,
    borderTopLeftRadius: 5,
  },
  vfTopRight: {
    top: 9,
    right: 9,
    borderTopWidth: 2.2,
    borderRightWidth: 2.2,
    borderTopRightRadius: 5,
  },
  vfBottomLeft: {
    bottom: 9,
    left: 9,
    borderBottomWidth: 2.2,
    borderLeftWidth: 2.2,
    borderBottomLeftRadius: 5,
  },
  vfBottomRight: {
    bottom: 9,
    right: 9,
    borderBottomWidth: 2.2,
    borderRightWidth: 2.2,
    borderBottomRightRadius: 5,
  },
  vfReticle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
  },
  galleryIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryTextCol: {
    flex: 1,
  },
  galleryTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  gallerySub: {
    fontSize: 12,
    marginTop: 1,
  },
  galleryChevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropSection: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  cropScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  cropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  cropChipComingSoon: {
    borderStyle: 'dashed',
  },
  cropChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  comingSoonPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  comingSoonText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  tipsSection: {
    marginBottom: 16,
  },
  tipsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  tipsSectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  tipsScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  tipPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: 224,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  tipIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tipText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    flex: 1,
  },
  recentSection: {
    marginTop: 2,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingVertical: 26,
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    fontWeight: '500',
  },
});
