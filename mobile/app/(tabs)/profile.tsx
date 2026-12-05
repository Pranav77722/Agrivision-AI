import React, { useState } from 'react';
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
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Container } from '../../src/components/layout/Container';
import { Card } from '../../src/components/ui/Card';
import { Avatar } from '../../src/components/ui/Avatar';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { Divider } from '../../src/components/ui/Divider';
import { LanguageSelector } from '../../src/components/common/LanguageSelector';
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
          {t('profile:title')}
        </Text>
        <Text style={[styles.screenSubtitle, { color: theme.colors.textSecondary }]}>
          {t('profile:subtitle')}
        </Text>
      </View>

      <Container contentContainerStyle={styles.containerContent}>
        {/* User Card */}
        <Card style={styles.userCard}>
          <View style={styles.userRow}>
            <Avatar name={user?.fullName || 'Kisan'} size={60} />
            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: theme.colors.textPrimary }]}>
                {user?.fullName || 'Kisan'}
              </Text>
              <Text style={[styles.userPhone, { color: theme.colors.textSecondary }]}>
                {user?.email
                  ? `${user?.phoneNumber ? `${user.phoneNumber} • ` : ''}${user.email}`
                  : user?.phoneNumber || ''}
              </Text>
              <Text style={[styles.userLocation, { color: theme.colors.primary }]}>
                {user?.village ? `${user.village}, ${user.district}, ${user.state}` : 'Pune, Maharashtra'}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.colors.success, marginTop: 4 }}>
                ✓ Firebase Authenticated • {historyCount} Scan{historyCount === 1 ? '' : 's'}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: theme.colors.primaryLight,
              }}
              onPress={openEditModal}
            >
              <Ionicons name="create-outline" size={18} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
        </Card>

        {/* Farm Details Card */}
        <Card title={t('profile:farmDetailsHeader')} style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: theme.colors.textSecondary }]}>
              {t('profile:totalAcres')}
            </Text>
            <Text style={[styles.detailValue, { color: theme.colors.textPrimary }]}>
              {t('profile:acresUnit', { count: user?.totalAcres || 5 })}
            </Text>
          </View>
          <Divider />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: theme.colors.textSecondary }]}>
              {t('profile:primaryCrops')}
            </Text>
            <Text style={[styles.detailValue, { color: theme.colors.textPrimary }]}>
              {user?.primaryCrops && user.primaryCrops.length > 0
                ? user.primaryCrops.join(', ')
                : 'Tomato, Soybean, Wheat'}
            </Text>
          </View>
        </Card>

        {/* Language Selection Card */}
        <Card subtitle={t('profile:languageSubtitle')} title={t('profile:language')} style={styles.card}>
          <LanguageSelector />
        </Card>

        {/* App Preferences (Theme & Notifications) */}
        <Card title={t('profile:appPreferencesHeader')} style={styles.card}>
          <View style={styles.prefRow}>
            <View style={styles.prefLeft}>
              <Ionicons
                name={theme.isDark ? 'moon' : 'sunny'}
                size={22}
                color={theme.colors.primary}
              />
              <View>
                <Text style={[styles.prefTitle, { color: theme.colors.textPrimary }]}>
                  {theme.isDark ? t('profile:themeDark') : t('profile:themeLight')}
                </Text>
                <Text style={[styles.prefSub, { color: theme.colors.textSecondary }]}>
                  {t('profile:theme')}
                </Text>
              </View>
            </View>
            <Switch
              thumbColor="#FFFFFF"
              trackColor={{ false: '#CBD5E1', true: theme.colors.primary }}
              value={theme.isDark}
              onValueChange={theme.toggleTheme}
            />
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
        <Card style={styles.card}>
          <TouchableOpacity
            style={styles.navLink}
            onPress={() => router.push('/archive' as any)}
          >
            <View style={styles.linkLeft}>
              <Ionicons name="time-outline" size={20} color={theme.colors.textPrimary} />
              <Text style={[styles.linkText, { color: theme.colors.textPrimary }]}>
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
              <Ionicons name="document-text-outline" size={20} color={theme.colors.textPrimary} />
              <Text style={[styles.linkText, { color: theme.colors.textPrimary }]}>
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
        <Card style={styles.aboutCard}>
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
  containerContent: {
    paddingBottom: 110,
  },
  userCard: {
    marginVertical: 10,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
  },
  userPhone: {
    fontSize: 13,
    marginTop: 2,
  },
  userLocation: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  card: {
    marginVertical: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  detailLabel: {
    fontSize: 14,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  prefLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  navLink: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  linkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
