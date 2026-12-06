import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SafeArea } from '../../src/components/layout/SafeArea';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { ThemeToggle } from '../../src/components/common/ThemeToggle';
import { authService } from '../../src/services/authService';
import { useTheme } from '../../src/hooks/useTheme';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation(['onboarding', 'common']);
  const theme = useTheme();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSendReset = async () => {
    const trimmed = identifier.trim();
    if (!trimmed) {
      setErrorMsg(t('common:requiredField'));
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSentMessage(null);

    try {
      const result = await authService.sendPasswordReset(trimmed);
      setSentMessage(result.message);
    } catch (err: any) {
      setErrorMsg(err?.message || t('common:networkError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeArea style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity
            accessibilityRole="button"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.backBtn}
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace('/(auth)/login' as any)
            }
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
          </TouchableOpacity>
          <ThemeToggle size="sm" />
        </View>

        <View style={styles.header}>
          <View style={[styles.iconBox, { backgroundColor: theme.colors.primaryLight }]}>
            <Ionicons name="key-outline" size={32} color={theme.colors.primary} />
          </View>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
            {t('onboarding:forgotPasswordTitle')}
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            Enter your registered email address to receive a Firebase password reset link.
          </Text>
        </View>

        {errorMsg && (
          <View style={[styles.errorBox, { backgroundColor: theme.colors.dangerLight }]}>
            <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>{errorMsg}</Text>
          </View>
        )}

        {sentMessage ? (
          <View style={[styles.successBox, { backgroundColor: theme.colors.successLight }]}>
            <Ionicons name="checkmark-circle" size={28} color={theme.colors.success} />
            <Text style={[styles.successText, { color: theme.colors.primary }]}>
              {sentMessage}
            </Text>
            <Button
              size="md"
              style={styles.backToLogin}
              title={t('onboarding:loginButton')}
              variant="primary"
              onPress={() => router.replace('/(auth)/login' as any)}
            />
          </View>
        ) : (
          <View style={styles.form}>
            <Input
              autoCapitalize="none"
              keyboardType="email-address"
              label={t('onboarding:phoneOrEmail')}
              leftIcon={
                <Ionicons name="mail-outline" size={20} color={theme.colors.textSecondary} />
              }
              placeholder="farmer@example.com or +91 98765 43210"
              value={identifier}
              onChangeText={setIdentifier}
            />

            <Button
              loading={loading}
              size="lg"
              style={styles.submitBtn}
              title={t('onboarding:sendResetCode')}
              variant="primary"
              onPress={handleSendReset}
            />
          </View>
        )}
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    paddingVertical: 8,
  },
  header: {
    marginTop: 16,
    marginBottom: 28,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  form: {
    width: '100%',
  },
  submitBtn: {
    marginTop: 16,
  },
  successBox: {
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
    gap: 12,
  },
  successText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  backToLogin: {
    marginTop: 8,
    width: '100%',
  },
});
