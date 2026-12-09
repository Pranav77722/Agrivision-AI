import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Switch,
  Image,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  TAB_ANIM_DURATION_MS,
  TAB_ANIM_EASING,
} from '../../src/components/common/TabTransition';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { Card } from '../../src/components/ui/Card';
import { Avatar } from '../../src/components/ui/Avatar';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { Divider } from '../../src/components/ui/Divider';
import { Modal } from '../../src/components/ui/Modal';
import { LanguageSelector } from '../../src/components/common/LanguageSelector';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import { useAuthStore } from '../../src/store/authStore';
import { useDiagnosisStore } from '../../src/store/diagnosisStore';
import { resolvePressOrigin, useTheme } from '../../src/hooks/useTheme';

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
  const reducedMotion = useReducedMotion();
  const [segmentWidth, setSegmentWidth] = useState(0);
  const themeSlideProgress = useSharedValue(theme.isDark ? 1 : 0);

  useEffect(() => {
    const target = theme.isDark ? 1 : 0;
    cancelAnimation(themeSlideProgress);
    if (reducedMotion) {
      themeSlideProgress.set(target);
      return;
    }
    themeSlideProgress.set(
      withTiming(target, {
        duration: TAB_ANIM_DURATION_MS,
        easing: TAB_ANIM_EASING,
      })
    );
  }, [theme.isDark, reducedMotion, themeSlideProgress]);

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
                onPress={(e) =>
                  resolvePressOrigin(e, undefined, (origin) =>
                    theme.requestThemeMode('light', origin)
                  )
                }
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
                onPress={(e) =>
                  resolvePressOrigin(e, undefined, (origin) =>
                    theme.requestThemeMode('dark', origin)
                  )
                }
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
        footer={
          <View style={styles.editFooterRow}>
            <Button
              size="lg"
              style={styles.editCancelBtn}
              title={t('common:cancel', { defaultValue: 'Cancel' })}
              variant="outline"
              onPress={() => setEditModalOpen(false)}
            />
            <Button
              loading={savingProfile}
              size="lg"
              style={styles.editSaveBtn}
              title={t('common:save', { defaultValue: 'Save' })}
              variant="primary"
              onPress={handleSaveProfile}
            />
          </View>
        }
        icon="person-outline"
        keyboardAware
        maxHeightPct="88%"
        maxWidth={560}
        subtitle={t('profile:farmDetailsHeader', { defaultValue: 'Farm Profile' })}
        title={t('profile:editProfile', { defaultValue: 'Edit Profile' })}
        variant="sheet"
        visible={editModalOpen}
        onClose={() => setEditModalOpen(false)}
      >
        <ScrollView
          contentContainerStyle={styles.editModalScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.editSectionLabel, { color: theme.colors.textSecondary }]}>
            {t('profile:farmerName', { defaultValue: 'Farmer Name' })} &amp; Contact
          </Text>
          <Input
            label={t('profile:farmerName', { defaultValue: 'Full Name' })}
            value={editName}
            onChangeText={setEditName}
          />
          <Input
            keyboardType="phone-pad"
            label={t('profile:phone', { defaultValue: 'Mobile Number' })}
            value={editPhone}
            onChangeText={setEditPhone}
          />

          <Text style={[styles.editSectionLabel, { color: theme.colors.textSecondary }]}>
            {t('profile:farmDetailsHeader', { defaultValue: 'Farm Location & Area' })}
          </Text>
          <View style={styles.editTwoColRow}>
            <View style={styles.editHalfField}>
              <Input
                label={t('profile:village', { defaultValue: 'Village' })}
                value={editVillage}
                onChangeText={setEditVillage}
              />
            </View>
            <View style={styles.editHalfField}>
              <Input
                label={t('profile:district', { defaultValue: 'District' })}
                value={editDistrict}
                onChangeText={setEditDistrict}
              />
            </View>
          </View>
          <View style={styles.editTwoColRow}>
            <View style={styles.editHalfField}>
              <Input
                label={t('profile:state', { defaultValue: 'State' })}
                value={editState}
                onChangeText={setEditState}
              />
            </View>
            <View style={styles.editHalfField}>
              <Input
                keyboardType="numeric"
                label={t('profile:totalAcres', { defaultValue: 'Total Acres' })}
                value={editAcres}
                onChangeText={setEditAcres}
              />
            </View>
          </View>

          <Text style={[styles.editSectionLabel, { color: theme.colors.textSecondary }]}>
            {t('profile:primaryCrops', { defaultValue: 'Primary Crops' })}
          </Text>
          <View style={styles.editCropGrid}>
            {CROP_CHOICES.map((c) => {
              const sel = editCrops.includes(c);
              return (
                <TouchableOpacity
                  key={c}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: sel }}
                  activeOpacity={0.8}
                  style={[
                    styles.editCropChip,
                    {
                      backgroundColor: sel
                        ? theme.colors.primary
                        : theme.colors.surfaceElevated,
                      borderColor: sel ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                  onPress={() => toggleEditCrop(c)}
                >
                  <Ionicons
                    color={sel ? '#FFFFFF' : theme.colors.primary}
                    name={sel ? 'checkmark-circle' : 'leaf-outline'}
                    size={15}
                  />
                  <Text
                    style={[
                      styles.editCropChipText,
                      { color: sel ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}
                  >
                    {c}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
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
  editModalScroll: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  editSectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: 4,
    marginBottom: 8,
  },
  editTwoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editHalfField: {
    flex: 1,
  },
  editCropGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  editCropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  editCropChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  editFooterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editCancelBtn: {
    flex: 1,
  },
  editSaveBtn: {
    flex: 1.5,
  },
});
