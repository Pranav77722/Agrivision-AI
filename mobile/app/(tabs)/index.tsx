import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { WeatherCard } from '../../src/components/dashboard/WeatherCard';
import { QuickActions } from '../../src/components/dashboard/QuickActions';
import { StatsCard } from '../../src/components/dashboard/StatsCard';
import { DiagnosisCard } from '../../src/components/diagnosis/DiagnosisCard';
import { SkeletonLoader } from '../../src/components/ui/SkeletonLoader';
import { Card } from '../../src/components/ui/Card';
import { LanguageSelector } from '../../src/components/common/LanguageSelector';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import { KisanAssistantFab } from '../../src/components/dashboard/KisanAssistantFab';
import { weatherService, LiveWeatherData } from '../../src/services/weatherService';
import { useAuthStore } from '../../src/store/authStore';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useTheme } from '../../src/hooks/useTheme';

export default function DashboardScreen() {
  const { t } = useTranslation(['dashboard', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const history = useDiagnosisStore((s) => s.history);
  const deletingId = useDiagnosisStore((s) => s.deletingId);
  const syncFromFirebase = useDiagnosisStore((s) => s.syncFromFirebase);
  const removeDiagnosis = useDiagnosisStore((s) => s.removeDiagnosis);
  const [refreshing, setRefreshing] = useState(false);
  const [weatherData, setWeatherData] = useState<LiveWeatherData | null>(null);
  const [deviceLocationName, setDeviceLocationName] = useState<string>(user?.district || 'Pune');

  const farmerName = user?.fullName || 'Kisan';

  React.useEffect(() => {
    syncFromFirebase();
  }, [syncFromFirebase]);

  React.useEffect(() => {
    let isMounted = true;
    const loadRealWeather = async () => {
      try {
        const data = await weatherService.fetchLiveWeather(undefined, undefined, user?.district);
        if (isMounted) {
          setWeatherData(data);
          if (data.location) {
            setDeviceLocationName(data.location);
          }
        }
      } catch (e) {
        console.warn('Real weather load failed:', e);
      }
    };
    loadRealWeather();
    return () => {
      isMounted = false;
    };
  }, [user?.district]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const [data] = await Promise.all([
        weatherService.fetchLiveWeather(undefined, undefined, user?.district),
        syncFromFirebase(),
      ]);
      setWeatherData(data);
      if (data.location) {
        setDeviceLocationName(data.location);
      }
    } catch {}
    setRefreshing(false);
  };

  // Dynamic stats calculated from real scan history
  const totalScans = history.length;
  const criticalCount = history.filter(
    (h) => h.severity?.severityClass === 'severe' || h.severity?.severityClass === 'critical'
  ).length;
  const atRiskCount = history.filter(
    (h) => h.severity?.severityClass === 'moderate'
  ).length;
  const healthyCount = history.filter(
    (h) => h.isHealthy || h.severity?.severityClass === 'mild'
  ).length;

  const screenBg = theme.isDark ? theme.colors.background : '#F7F9F7';
  const cardSurface = theme.isDark ? theme.colors.surface : '#FFFFFF';
  const subtleBorder = theme.isDark ? theme.colors.border : '#DCE6DF';
  const headingColor = theme.isDark ? theme.colors.textPrimary : '#18241C';
  const subtextColor = theme.isDark ? theme.colors.textSecondary : '#536759';

  return (
    <SafeArea style={{ ...styles.safeArea, backgroundColor: screenBg }}>
      {/* Header bar */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: cardSurface,
            borderBottomColor: subtleBorder,
          },
        ]}
      >
        <View style={styles.userRow}>
          <Image
            source={require('../../assets/logo.png')}
            style={[
              styles.headerLogo,
              {
                borderColor: subtleBorder,
              },
            ]}
            resizeMode="contain"
          />
          <View style={styles.userInfo}>
            <Text
              numberOfLines={1}
              style={[styles.greeting, { color: headingColor }]}
            >
              {t('dashboard:greeting', { name: farmerName })}
            </Text>
            <View style={styles.locationRow}>
              <Ionicons name="location-sharp" size={12} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={[styles.villageSub, { color: subtextColor }]}
              >
                {weatherData?.fullHierarchy || (deviceLocationName ? `${deviceLocationName}, Sangamner • Ahilyanagar` : 'Gunjalwadi, Sangamner • Ahilyanagar')}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.headerRight}>
          <ThemeToggle size="sm" />
          <LanguageSelector compact />
          <TouchableOpacity
            accessibilityRole="button"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.isDark ? theme.colors.surfaceElevated : '#F7F9F7',
                borderColor: subtleBorder,
              },
            ]}
            onPress={() => router.push('/reports' as any)}
          >
            <Ionicons name="notifications-outline" size={18} color={headingColor} />
            {criticalCount > 0 && <View style={styles.notifDot} />}
          </TouchableOpacity>
        </View>
      </View>

      <Container
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 150, 162),
        }}
        refreshing={refreshing}
        style={{ backgroundColor: screenBg }}
        withTabBarOffset
        onRefresh={onRefresh}
      >
        {/* Hero ML Scan Banner */}
        <TouchableOpacity
          activeOpacity={0.9}
          style={[
            styles.heroBanner,
            {
              backgroundColor: '#14532D',
              borderColor: '#1E6B3C',
            },
          ]}
          onPress={() => router.push('/(tabs)/diagnose' as any)}
        >
          <View pointerEvents="none" style={styles.heroGlowOrb} />
          <View pointerEvents="none" style={styles.heroBottomShade} />
          <View style={styles.heroBannerContent}>
            <View style={styles.heroPill}>
              <Ionicons name="hardware-chip-outline" size={12} color="#F4B942" />
              <Text style={styles.heroPillText}>133-CLASS ML PATHOLOGY</Text>
            </View>
            <Text style={styles.heroTitle}>Check Your Crop Health</Text>
            <Text style={styles.heroSub}>
              Snap a leaf or tuber for instant ML diagnosis, severity & organic/chemical care.
            </Text>
          </View>
          <View style={styles.heroCameraHalo}>
            <View style={styles.heroCameraBtn}>
              <Ionicons name="camera" size={24} color="#14532D" />
            </View>
          </View>
        </TouchableOpacity>

        {/* Weather Card with Live Open-Meteo & GPS Data */}
        {!weatherData ? (
          <Card style={{ marginVertical: 8 }}>
            <SkeletonLoader height={20} width="55%" style={{ marginBottom: 10 }} />
            <SkeletonLoader height={42} width="100%" style={{ marginBottom: 10 }} />
            <SkeletonLoader height={18} width="80%" />
          </Card>
        ) : (
          <WeatherCard
            condition={weatherData?.weatherCondition}
            district={weatherData?.formattedLocation || deviceLocationName || 'Gunjalwadi, Sangamner'}
            hierarchy={weatherData?.district ? `${weatherData.district}, Maharashtra` : 'Ahilyanagar, Maharashtra'}
            humidity={weatherData?.humidity}
            icon={weatherData?.weatherIcon}
            isLiveGps={weatherData?.isLiveGps}
            locationName={weatherData?.formattedLocation || deviceLocationName || 'Gunjalwadi, Sangamner'}
            rainfall={weatherData?.rainfall}
            sprayingNote={weatherData?.sprayingNote}
            temperature={weatherData?.temperature}
            temperatureMax={weatherData?.temperatureMax}
            temperatureMin={weatherData?.temperatureMin}
            updatedAt={weatherData?.updatedAt}
            windSpeed={weatherData?.windSpeed}
            onRefresh={onRefresh}
          />
        )}

        {/* Quick Actions Grid */}
        <QuickActions />

        {/* Health Summary Stats */}
        <StatsCard
          atRiskCount={atRiskCount}
          criticalCount={criticalCount}
          healthyCount={healthyCount}
          totalScans={totalScans}
        />

        {/* Dynamic Seasonal & Agronomic Advisory Card */}
        <Card
          subtitle={
            weatherData?.temperature
              ? `Real-time Field Advisory • ${weatherData.temperature}°C, ${weatherData.humidity}% RH`
              : 'Rabi Season Advisory'
          }
          title="Agronomic Field Insights"
          style={[styles.seasonalCard, { borderColor: subtleBorder }]}
        >
          <View style={styles.seasonalRow}>
            <View
              style={[
                styles.seasonalIconBox,
                { backgroundColor: theme.isDark ? '#451A03' : '#FEF6DF' },
              ]}
            >
              <Ionicons name="bulb-outline" size={20} color="#D97706" />
            </View>
            <Text style={[styles.seasonalText, { color: headingColor }]}>
              {weatherData?.sprayingNote
                ? `${weatherData.sprayingNote} Based on live humidity (${weatherData.humidity}%), maintain routine morning inspection for fungal spores.`
                : t('dashboard:seasonalAdvice')}
            </Text>
          </View>
        </Card>

        {/* Recent Diagnoses Section */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: headingColor }]}>
            {t('dashboard:recentDiagnoses')}
          </Text>
          <TouchableOpacity
            style={[
              styles.viewAllPill,
              { backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC' },
            ]}
            onPress={() => router.push('/archive' as any)}
          >
            <Text
              style={[
                styles.viewAllText,
                { color: theme.isDark ? '#4ADE80' : '#14532D' },
              ]}
            >
              {t('dashboard:viewAllScans')}
            </Text>
          </TouchableOpacity>
        </View>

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
                name="leaf-outline"
                size={24}
                color={theme.isDark ? '#4ADE80' : '#14532D'}
              />
            </View>
            <Text style={[styles.emptyText, { color: subtextColor }]}>
              {t('dashboard:noDiagnosesYet')}
            </Text>
            <TouchableOpacity
              style={[
                styles.emptyCtaBtn,
                { backgroundColor: theme.isDark ? theme.colors.primary : '#14532D' },
              ]}
              onPress={() => router.push('/(tabs)/diagnose' as any)}
            >
              <Ionicons name="camera" size={15} color="#FFFFFF" />
              <Text style={styles.emptyCtaText}>Scan First Crop Leaf</Text>
            </TouchableOpacity>
          </View>
        ) : (
          history.slice(0, 3).map((item) => (
            <DiagnosisCard
              key={item.id}
              deleting={deletingId === item.id}
              item={item}
              onDelete={() =>
                Alert.alert(
                  'Delete Scan',
                  `Delete "${item.diseaseName}" from Cloudinary and Firebase?`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => removeDiagnosis(item.id, item),
                    },
                  ]
                )
              }
              onPress={() => router.push(`/diagnosis/${item.id}` as any)}
            />
          ))
        )}
      </Container>

      <KisanAssistantFab onPress={() => router.push('/assistant' as any)} />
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
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
    marginRight: 6,
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  headerLogo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.2,
    backgroundColor: '#FFFFFF',
  },
  greeting: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  villageSub: {
    fontSize: 11,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#DC2626',
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 17,
    paddingVertical: 16,
    marginBottom: 10,
    gap: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  heroGlowOrb: {
    position: 'absolute',
    right: -28,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
  },
  heroBottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '42%',
    backgroundColor: 'rgba(7, 36, 18, 0.24)',
  },
  heroBannerContent: {
    flex: 1,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(134, 239, 172, 0.25)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
    marginBottom: 8,
  },
  heroPillText: {
    color: '#EAF7EB',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 18.5,
    fontWeight: '800',
    lineHeight: 23,
    letterSpacing: -0.3,
  },
  heroSub: {
    color: '#DCFCE7',
    fontSize: 12.5,
    lineHeight: 17.5,
    marginTop: 5,
  },
  heroCameraHalo: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCameraBtn: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  seasonalCard: {
    marginVertical: 10,
  },
  seasonalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 2,
  },
  seasonalIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  seasonalText: {
    fontSize: 13,
    lineHeight: 20,
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  viewAllPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingVertical: 24,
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
  emptyCtaBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
  },
  emptyCtaText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
