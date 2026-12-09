import React, { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';
import { useReducedMotion } from 'react-native-reanimated';
import i18n, { initI18n } from '../src/i18n';
import { useThemeStore } from '../src/store/themeStore';
import { useLanguageStore } from '../src/store/languageStore';
import { useDiagnosisStore } from '../src/store/diagnosisStore';
import { useAuthStore } from '../src/store/authStore';
import { useTheme } from '../src/hooks/useTheme';
import { ThemeTransitionOverlay } from '../src/components/common/ThemeTransitionOverlay';

SplashScreen.preventAutoHideAsync().catch(() => {});
SystemUI.setBackgroundColorAsync('#0A140F').catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 1000 * 60 * 5,
    },
  },
});

function RootNavigation() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const appCaptureRef = useRef<ComponentRef<typeof View> | null>(null);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {});
  }, [theme.colors.background]);

  const navTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: theme.isDark,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.textPrimary,
        border: theme.colors.border,
        notification: theme.colors.primary,
      },
    };
  }, [
    theme.isDark,
    theme.colors.primary,
    theme.colors.background,
    theme.colors.surface,
    theme.colors.textPrimary,
    theme.colors.border,
  ]);

  return (
    <ThemeProvider value={navTheme}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View
          ref={appCaptureRef}
          collapsable={false}
          style={{ flex: 1, backgroundColor: theme.colors.background }}
        >
          <StatusBar animated style={theme.isDark ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.background },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="diagnosis/camera"
              options={{
                animation: 'fade',
                contentStyle: { backgroundColor: '#000000' },
              }}
            />
            <Stack.Screen name="diagnosis/preview" />
            <Stack.Screen name="diagnosis/results" />
            <Stack.Screen name="diagnosis/[id]" />
            <Stack.Screen name="ensemble/index" />
            <Stack.Screen name="pest/index" />
            <Stack.Screen name="severity/index" />
            <Stack.Screen name="explainability/index" />
            <Stack.Screen name="yield/index" />
            <Stack.Screen name="recommendations/[id]" />
            <Stack.Screen
              name="assistant/index"
              options={{
                animation: reducedMotion ? 'none' : 'fade_from_bottom',
                animationDuration: 280,
                gestureEnabled: true,
                fullScreenGestureEnabled: true,
              }}
            />
            <Stack.Screen name="reports/index" />
            <Stack.Screen name="archive/index" />
            <Stack.Screen name="settings/language" />
            <Stack.Screen name="settings/theme" />
          </Stack>
        </View>
        <ThemeTransitionOverlay captureTargetRef={appCaptureRef} />
      </View>
    </ThemeProvider>
  );
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch() {
    SplashScreen.hideAsync().catch(() => {});
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, backgroundColor: '#0A140F', padding: 24, paddingTop: 56 }}>
          <Text style={{ color: '#4ADE80', fontSize: 18, fontWeight: '700', marginBottom: 8 }}>
            Agrivision AI+ Recovery
          </Text>
          <ScrollView style={{ flex: 1, backgroundColor: '#122019', borderRadius: 12, padding: 12 }}>
            <Text selectable style={{ color: '#F3F4F6', fontSize: 13 }}>
              {this.state.error.message}
              {'\n\n'}
              {this.state.error.stack || ''}
            </Text>
          </ScrollView>
          <TouchableOpacity
            onPress={() => this.setState({ error: null })}
            style={{
              marginTop: 16,
              backgroundColor: '#15803D',
              paddingVertical: 14,
              borderRadius: 12,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  const [appIsReady, setAppIsReady] = useState(false);
  const initializeTheme = useThemeStore((s) => s.initializeTheme);
  const initializeLanguage = useLanguageStore((s) => s.initializeLanguage);
  const initializeHistory = useDiagnosisStore((s) => s.initializeHistory);
  const initializeAuth = useAuthStore((s) => s.initializeAuth);

  useEffect(() => {
    async function prepare() {
      try {
        await Promise.all([
          initI18n(),
          initializeTheme(),
          initializeLanguage(),
          initializeHistory(),
          initializeAuth(),
        ]);
      } catch (e) {
        console.warn('Initialization error:', e);
      } finally {
        setAppIsReady(true);
        await SplashScreen.hideAsync().catch(() => {});
      }
    }
    prepare();
  }, [initializeTheme, initializeLanguage, initializeHistory, initializeAuth]);

  const isDark = useThemeStore((s) => s.isDark);

  if (!appIsReady) {
    return null;
  }

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView
        style={{ flex: 1, backgroundColor: isDark ? '#0A140F' : '#F7F9F7' }}
      >
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider style={{ backgroundColor: isDark ? '#0A140F' : '#F7F9F7' }}>
            <I18nextProvider i18n={i18n}>
              <RootNavigation />
            </I18nextProvider>
          </SafeAreaProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}
