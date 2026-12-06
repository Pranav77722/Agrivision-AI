import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Switch,
  Image,
  Modal,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { Card } from '../../src/components/ui/Card';
import { Avatar } from '../../src/components/ui/Avatar';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { Divider } from '../../src/components/ui/Divider';
import { LanguageSelector } from '../../src/components/common/LanguageSelector';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import { useAuthStore } from '../../src/store/authStore';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { useTheme } from '../../src/hooks/useTheme';

const CROP_CHOICES = [
  'Tomato',
  'Potato',
  'Wheat',
  'Rice',
  'Soybean',
  'Cotton',
  'Onion',
  'Maize',
  'Sugarcane',
];

export default function ProfileTabScreen() {
  const { t } = useTranslation(['profile', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const historyCount = useDiagnosisStore((s) => s.history.length);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [editName, setEditName] = useState(user?.fullName || '');
  const [editPhone, setEditPhone] = useState(user?.phoneNumber || '');
  const [editVillage, setEditVillage] = useState(user?.village || '');
  const [editDistrict, setEditDistrict] = useState(user?.district || '');
  const [editState, setEditState] = useState(user?.state || '');
  const [editAcres, setEditAcres] = useState(String(user?.totalAcres || 5));
  const [editCrops, setEditCrops] = useState<string[]>(user?.primaryCrops || ['Tomato', 'Wheat']);
  const [segmentWidth, setSegmentWidth] = useState(0);
  const themeSlideProgress = useSharedValue(theme.isDark ? 1 : 0);

  useEffect(() => {
    themeSlideProgress.value = withSpring(theme.isDark ? 1 : 0, {
      damping: 18,
      stiffness: 220,
      mass: 0.75,
    });
  }, [theme.isDark, themeSlideProgress]);

  const themeOptionWidth = segmentWidth > 16 ? (segmentWidth - 2 - 8 - 4) / 2 : 0;
  const themeSegmentPillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: themeSlideProgress.value * (themeOptionWidth + 4) }],
  }));

  const openEditModal = () => {
    setEditName(user?.fullName || '');
    setEditPhone(user?.phoneNumber || '');
    setEditVillage(user?.village || '');
    setEditDistrict(user?.district || '');
    setEditState(user?.state || '');
    setEditAcres(String(user?.totalAcres || 5));
    setEditCrops(user?.primaryCrops?.length ? user.primaryCrops : ['Tomato', 'Wheat']);
    setEditModalOpen(true);
  };

  const toggleEditCrop = (crop: string) => {
    if (editCrops.includes(crop)) {
      if (editCrops.length > 1) {
        setEditCrops(editCrops.filter((c) => c !== crop));
      }
    } else {
      setEditCrops([...editCrops, crop]);
    }
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert(t('common:error'), 'Name cannot be empty.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        fullName: editName.trim(),
        phoneNumber: editPhone.trim(),
        village: editVillage.trim() || 'Gunjalwadi',
        district: editDistrict.trim() || 'Sangamner, Ahilyanagar',
        state: editState.trim() || 'Maharashtra',
        totalAcres: parseFloat(editAcres) || 5,
        primaryCrops: editCrops,
      });
      setEditModalOpen(false);
      Alert.alert(t('common:success'), 'Farm profile synced to Firebase.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(t('profile:logout'), t('profile:logoutConfirm'), [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: t('profile:logout'),
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(auth)/welcome' as any);
        },
      },
    ]);
  };

  const screenBg = theme.isDark ? theme.colors.background : '#F7F9F7';
  const cardSurface = theme.isDark ? theme.colors.surface : '#FFFFFF';
  const subtleBorder = theme.isDark ? theme.colors.border : '#DCE6DF';
  const headingColor = theme.isDark ? theme.colors.textPrimary : '#18241C';
  const subtextColor = theme.isDark ? theme.colors.textSecondary : '#536759';
  const accentGreen = theme.isDark ? theme.colors.primary : '#14532D';

  return (
    <SafeArea style={{ ...styles.safeArea, backgroundColor: screenBg }}>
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
            {t('profile:title')}
          </Text>
          <Text numberOfLines={2} style={[styles.screenSubtitle, { color: subtextColor }]}>
            {t('profile:subtitle')}
          </Text>
        </View>
        <ThemeToggle size="sm" />
      </View>

      <Container
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 116, 128),
        }}
        style={{ backgroundColor: screenBg }}
        withTabBarOffset
      >
        {/* User Card */}
        <Card style={[styles.userCard, { borderColor: subtleBorder }]}>
          <View style={styles.userRow}>
            <Avatar name={user?.fullName || 'Kisan'} size={58} />
            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: headingColor }]}>
                {user?.fullName || 'Kisan'}
              </Text>
              <Text style={[styles.userPhone, { color: subtextColor }]}>
                {user?.email
                  ? `${user?.phoneNumber ? `${user.phoneNumber} • ` : ''}${user.email}`
                  : user?.phoneNumber || ''}
              </Text>
              <Text style={[styles.userLocation, { color: accentGreen }]}>
                {user?.village ? `${user.village}, ${user.district}, ${user.state}` : 'Pune, Maharashtra'}
              </Text>
              <View
                style={[
                  styles.authBadgePill,
                  { backgroundColor: theme.isDark ? '#0B2918' : '#E8F3EC' },
                ]}
              >
                <Text
                  style={[
                    styles.authBadgeText,
                    { color: theme.isDark ? '#4ADE80' : '#14532D' },
                  ]}
                >
                  ✓ Firebase Authenticated • {historyCount} Scan{historyCount === 1 ? '' : 's'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={[
                styles.editProfileBtn,
                {
                  backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC',
                  borderColor: theme.isDark ? '#27523A' : '#CFE3D6',
                },
              ]}
              onPress={openEditModal}
            >
              <Ionicons name="create-outline" size={18} color={accentGreen} />
            </TouchableOpacity>
          </View>
        </Card>

        {/* Farm Details Card */}
        <Card title={t('profile:farmDetailsHeader')} style={[styles.card, { borderColor: subtleBorder }]}>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: subtextColor }]}>
              {t('profile:totalAcres')}
            </Text>
            <Text style={[styles.detailValue, { color: headingColor }]}>
              {t('profile:acresUnit', { count: user?.totalAcres || 5 })}
            </Text>
          </View>
          <Divider />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: subtextColor }]}>
              {t('profile:primaryCrops')}
            </Text>
            <Text numberOfLines={2} style={[styles.detailValue, { color: headingColor }]}>
              {user?.primaryCrops && user.primaryCrops.length > 0
                ? user.primaryCrops.join(', ')
                : 'Tomato, Soybean, Wheat'}
            </Text>
          </View>
        </Card>

        {/* Language Selection Card */}
        <Card subtitle={t('profile:languageSubtitle')} title={t('profile:language')} style={[styles.card, { borderColor: subtleBorder }]}>
          <LanguageSelector />
        </Card>

        {/* App Preferences (Theme & Notifications) */}
        <Card title={t('profile:appPreferencesHeader')} style={[styles.card, { borderColor: subtleBorder }]}>
          <View style={styles.themePrefBlock}>
            <View style={styles.prefLeft}>
              <Ionicons
                name={theme.isDark ? 'moon' : 'sunny'}
                size={21}
                color={theme.colors.primary}
              />
              <View style={styles.prefTextCol}>
                <Text style={[styles.prefTitle, { color: theme.colors.textPrimary }]}>
                  {t('profile:theme')}
                </Text>
                <Text style={[styles.prefSub, { color: theme.colors.textSecondary }]}>
                  {theme.isDark ? t('profile:themeDark') : t('profile:themeLight')}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.themeModeSegment,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.border,
                },
              ]}
              onLayout={(e) => setSegmentWidth(e.nativeEvent.layout.width)}
            >
              {themeOptionWidth > 0 && (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.themeModeActivePill,
                    {
                      width: themeOptionWidth,
                      backgroundColor: accentGreen,
                    },
                    themeSegmentPillStyle,
                  ]}
                />
              )}

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: !theme.isDark }}
                activeOpacity={0.8}
                style={styles.themeModeBtn}
                onPress={() => void theme.setThemeMode('light')}
              >
                <Ionicons
                  color={!theme.isDark ? theme.colors.white : '#D97706'}
                  name="sunny"
                  size={15}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.themeModeBtnText,
                    {
                      color: !theme.isDark ? theme.colors.white : theme.colors.textSecondary,
                    },
                  ]}
                >
                  {t('profile:themeLight')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: theme.isDark }}
                activeOpacity={0.8}
                style={styles.themeModeBtn}
                onPress={() => void theme.setThemeMode('dark')}
              >
                <Ionicons
                  color={theme.isDark ? theme.colors.white : theme.colors.textSecondary}
                  name="moon"
                  size={15}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.themeModeBtnText,
                    {
                      color: theme.isDark ? theme.colors.white : theme.colors.textSecondary,
                    },
                  ]}
                >
                  {t('profile:themeDark')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <Divider />

          <View style={styles.prefRow}>
            <View style={styles.prefLeft}>
              <Ionicons name="notifications-outline" size={22} color={theme.colors.primary} />
              <View>
                <Text style={[styles.prefTitle, { color: theme.colors.textPrimary }]}>
                  {t('profile:notifications')}
                </Text>
                <Text style={[styles.prefSub, { color: theme.colors.textSecondary }]}>
                  {t('profile:notificationsSubtitle')}
                </Text>
              </View>
            </View>
            <Switch
              thumbColor="#FFFFFF"
              trackColor={{ false: '#CBD5E1', true: theme.colors.primary }}
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
            />
          </View>
        </Card>

        {/* Navigation Quick Links (Reports, Archive, AI Assistant) */}
        <Card style={[styles.card, { borderColor: subtleBorder }]}>
          <TouchableOpacity
            style={styles.navLink}
            onPress={() => router.push('/archive' as any)}
          >
            <View style={styles.linkLeft}>
              <View
                style={[
                  styles.navIconBadge,
                  { backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC' },
                ]}
              >
                <Ionicons name="time-outline" size={18} color={accentGreen} />
              </View>
              <Text style={[styles.linkText, { color: headingColor }]}>
                {t('profile:farmDetailsHeader')} Archive
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </TouchableOpacity>

          <Divider />

          <TouchableOpacity
            style={styles.navLink}
            onPress={() => router.push('/reports' as any)}
          >
            <View style={styles.linkLeft}>
              <View
                style={[
                  styles.navIconBadge,
                  { backgroundColor: theme.isDark ? '#0F2217' : '#E8F3EC' },
                ]}
              >
                <Ionicons name="document-text-outline" size={18} color={accentGreen} />
              </View>
              <Text style={[styles.linkText, { color: headingColor }]}>
                {t('common:download')} Reports
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </TouchableOpacity>
        </Card>

        {/* Logout Button */}
        <Button
          icon={<Ionicons name="log-out-outline" size={20} color="#FFFFFF" />}
          size="lg"
          style={styles.logoutBtn}
          title={t('profile:logout')}
          variant="danger"
          onPress={handleLogout}
        />

        {/* About App Card with Logo */}
        <Card style={[styles.aboutCard, { borderColor: subtleBorder }]}>
          <View style={styles.aboutRow}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.aboutLogo}
              resizeMode="contain"
            />
            <View style={styles.aboutContent}>
              <Text style={[styles.aboutTitle, { color: theme.colors.textPrimary }]}>
                Agrivision AI+
              </Text>
              <Text style={[styles.aboutTagline, { color: theme.colors.primary }]}>
                Smart Farming with AI
              </Text>
              <Text style={[styles.aboutDesc, { color: theme.colors.textSecondary }]}>
                AI-driven crop diagnosis, pest detection & yield analytics for Indian farmers.
              </Text>
            </View>
          </View>
        </Card>

        {/* App Version Info */}
        <Text style={[styles.versionText, { color: theme.colors.textMuted }]}>
          {t('profile:appVersion', { version: '1.0.0 (Build 42)' })}
        </Text>
      </Container>

      {/* Edit Farm Profile Modal */}
      <Modal
        animationType="slide"
        transparent
        visible={editModalOpen}
        onRequestClose={() => setEditModalOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: theme.colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: '85%',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary }}>
                Edit Farm Profile
              </Text>
              <TouchableOpacity onPress={() => setEditModalOpen(false)}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Input label="Full Name" value={editName} onChangeText={setEditName} />
              <Input label="Mobile Number" keyboardType="phone-pad" value={editPhone} onChangeText={setEditPhone} />
              <Input label="Village" value={editVillage} onChangeText={setEditVillage} />
              <Input label="District" value={editDistrict} onChangeText={setEditDistrict} />
              <Input label="State" value={editState} onChangeText={setEditState} />
              <Input label="Total Acres" keyboardType="numeric" value={editAcres} onChangeText={setEditAcres} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary, marginBottom: 8 }}>
                Primary Crops
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
                {CROP_CHOICES.map((c) => {
                  const sel = editCrops.includes(c);
                  return (
                    <TouchableOpacity
                      key={c}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 18,
                        backgroundColor: sel ? theme.colors.primary : theme.colors.background,
                        borderWidth: 1,
                        borderColor: sel ? theme.colors.primary : theme.colors.border,
                      }}
                      onPress={() => toggleEditCrop(c)}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: sel ? '#FFFFFF' : theme.colors.textSecondary }}>
                        {sel ? '✓ ' : ''}{c}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Button
                loading={savingProfile}
                size="lg"
                title="Save to Firebase"
                variant="primary"
                onPress={handleSaveProfile}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  userCard: {
    marginVertical: 8,
    borderRadius: 18,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontSize: 17.5,
    fontWeight: '800',
  },
  userPhone: {
    fontSize: 12.5,
    marginTop: 2,
  },
  userLocation: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  authBadgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 6,
  },
  authBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  editProfileBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  card: {
    marginVertical: 7,
    borderRadius: 18,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  detailLabel: {
    fontSize: 13.5,
  },
  detailValue: {
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  themePrefBlock: {
    paddingVertical: 6,
    gap: 10,
  },
  prefLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  prefTextCol: {
    flex: 1,
  },
  prefTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  prefSub: {
    fontSize: 12,
    marginTop: 2,
  },
  themeModeSegment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
    position: 'relative',
  },
  themeModeActivePill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 10,
  },
  themeModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    zIndex: 2,
  },
  themeModeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  navLink: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  linkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  navIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  logoutBtn: {
    marginTop: 16,
    marginBottom: 16,
  },
  aboutCard: {
    marginVertical: 12,
    padding: 16,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  aboutLogo: {
    width: 60,
    height: 60,
    borderRadius: 14,
  },
  aboutContent: {
    flex: 1,
  },
  aboutTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  aboutTagline: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  aboutDesc: {
    fontSize: 11.5,
    marginTop: 4,
    lineHeight: 16,
  },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    marginBottom: 8,
  },
});
