import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import * as SystemUI from 'expo-system-ui';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

export interface ThemeTransitionRequest {
  id: number;
  targetMode: ThemeMode;
  targetIsDark: boolean;
  origin?: ThemeTransitionOrigin;
  startedAt: number;
}

interface ThemeState {
  mode: ThemeMode;
  isDark: boolean;
  transitionRequest: ThemeTransitionRequest | null;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
  requestThemeMode: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void;
  toggleThemeWithOrigin: (origin?: ThemeTransitionOrigin) => void;
  clearTransitionRequest: (id: number) => void;
  initializeTheme: () => Promise<void>;
}

const THEME_STORAGE_KEY = '@agrivision_theme_mode';
let nextTransitionId = 1;

const resolveIsDark = (mode: ThemeMode): boolean => {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  const sys = Appearance.getColorScheme();
  return sys === 'dark';
};

const syncSystemBackground = (isDark: boolean) => {
  SystemUI.setBackgroundColorAsync(isDark ? '#0A140F' : '#F7F9F7').catch(() => {});
};

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: 'dark',
  isDark: true,
  transitionRequest: null,

  setThemeMode: async (mode: ThemeMode) => {
    const isDark = resolveIsDark(mode);
    syncSystemBackground(isDark);
    set({ mode, isDark });
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch (err) {
      console.warn('Failed to persist theme mode:', err);
    }
  },

  toggleTheme: async () => {
    const nextMode: ThemeMode = get().isDark ? 'light' : 'dark';
    await get().setThemeMode(nextMode);
  },

  requestThemeMode: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => {
    const active = get().transitionRequest;
    if (active && Date.now() - active.startedAt < 1200) {
      return;
    }

    const targetIsDark = resolveIsDark(mode);
    const currentIsDark = get().isDark;
    if (targetIsDark === currentIsDark) {
      set({ transitionRequest: null });
      void get().setThemeMode(mode);
      return;
    }

    const id = nextTransitionId++;
    set({
      transitionRequest: {
        id,
        targetMode: mode,
        targetIsDark,
        origin,
        startedAt: Date.now(),
      },
    });
  },

  toggleThemeWithOrigin: (origin?: ThemeTransitionOrigin) => {
    const active = get().transitionRequest;
    if (active && Date.now() - active.startedAt < 1200) {
      return;
    }
    const nextMode: ThemeMode = get().isDark ? 'light' : 'dark';
    get().requestThemeMode(nextMode, origin);
  },

  clearTransitionRequest: (id: number) => {
    const active = get().transitionRequest;
    if (active && active.id === id) {
      set({ transitionRequest: null });
    }
  },

  initializeTheme: async () => {
    try {
      const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'dark' || stored === 'light' || stored === 'system') {
        const isDark = resolveIsDark(stored as ThemeMode);
        syncSystemBackground(isDark);
        set({ mode: stored as ThemeMode, isDark });
      } else {
        syncSystemBackground(true);
        set({ mode: 'dark', isDark: true });
      }
    } catch {
      syncSystemBackground(true);
      set({ mode: 'dark', isDark: true });
    }
  },
}));
