import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile } from '../types';
import {
  firebaseAuthService,
  firebaseDbService,
  isSyntheticPhoneEmail,
} from '../services/firebase';
import { useDiagnosisStore } from './diagnosisStore';

interface AuthStoreState {
  user: UserProfile | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, refreshToken: string, user: UserProfile) => Promise<void>;
  register: (token: string, refreshToken: string, user: UserProfile) => Promise<void>;
  updateProfile: (user: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
  initializeAuth: () => Promise<void>;
}

const TOKEN_KEY = '@agrivision_auth_token';
const REFRESH_TOKEN_KEY = '@agrivision_refresh_token';
const USER_KEY = '@agrivision_user_profile';

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  user: null,
  token: null,
  refreshToken: null,
  isAuthenticated: false,
  isLoading: true,

  login: async (token, refreshToken, user) => {
    try {
      await AsyncStorage.multiSet([
        [TOKEN_KEY, token],
        [REFRESH_TOKEN_KEY, refreshToken],
        [USER_KEY, JSON.stringify(user)],
      ]);
      set({ user, token, refreshToken, isAuthenticated: true, isLoading: false });
      useDiagnosisStore.getState().initializeHistory(user.id).catch(() => {});
    } catch (error) {
      console.error('Failed to save auth state to AsyncStorage:', error);
    }
  },

  register: async (token, refreshToken, user) => {
    try {
      await AsyncStorage.multiSet([
        [TOKEN_KEY, token],
        [REFRESH_TOKEN_KEY, refreshToken],
        [USER_KEY, JSON.stringify(user)],
      ]);
      set({ user, token, refreshToken, isAuthenticated: true, isLoading: false });
      useDiagnosisStore.getState().initializeHistory(user.id).catch(() => {});
    } catch (error) {
      console.error('Failed to persist registration:', error);
    }
  },

  updateProfile: async (partialUser) => {
    const current = get().user;
    if (!current) return;
    const updated = { ...current, ...partialUser };
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(updated));
    set({ user: updated });
    try {
      await firebaseDbService.saveUserProfile(updated);
    } catch (e) {
      console.warn('Firestore profile update notice:', e);
    }
  },

  logout: async () => {
    try {
      try {
        await firebaseAuthService.logout();
      } catch (fbErr) {
        console.warn('Firebase signOut notice:', fbErr);
      }
      await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY]);
      await useDiagnosisStore.getState().clearHistory();
      set({
        user: null,
        token: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
      });
    } catch (error) {
      console.error('Failed to log out:', error);
    }
  },

  initializeAuth: async () => {
    set({ isLoading: true });
    try {
      const [fbUser, items] = await Promise.all([
        firebaseAuthService.waitForAuthReady(2500),
        AsyncStorage.multiGet([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY]),
      ]);

      const storedToken = items[0][1];
      const storedRefreshToken = items[1][1];
      const storedUserStr = items[2][1];
      const parsedStoredUser: UserProfile | null = storedUserStr
        ? JSON.parse(storedUserStr)
        : null;

      if (fbUser) {
        const firestoreProfile = await firebaseDbService.getUserProfile(fbUser.uid);
        const freshToken = storedToken || (await firebaseAuthService.getIdToken()) || '';
        const mergedUser: UserProfile = {
          id: fbUser.uid,
          fullName:
            firestoreProfile?.fullName ||
            parsedStoredUser?.fullName ||
            fbUser.displayName ||
            'Farmer',
          phoneNumber:
            firestoreProfile?.phoneNumber ||
            parsedStoredUser?.phoneNumber ||
            fbUser.phoneNumber ||
            '',
          email:
            firestoreProfile?.email ||
            parsedStoredUser?.email ||
            (!isSyntheticPhoneEmail(fbUser.email) ? fbUser.email || '' : ''),
          village: firestoreProfile?.village || parsedStoredUser?.village || 'Gunjalwadi',
          district:
            firestoreProfile?.district ||
            parsedStoredUser?.district ||
            'Sangamner, Ahilyanagar',
          state: firestoreProfile?.state || parsedStoredUser?.state || 'Maharashtra',
          totalAcres: firestoreProfile?.totalAcres || parsedStoredUser?.totalAcres || 5,
          primaryCrops:
            firestoreProfile?.primaryCrops ||
            parsedStoredUser?.primaryCrops || ['Tomato', 'Wheat'],
          createdAt:
            firestoreProfile?.createdAt ||
            parsedStoredUser?.createdAt ||
            new Date().toISOString(),
        };

        await AsyncStorage.multiSet([
          [TOKEN_KEY, freshToken],
          [REFRESH_TOKEN_KEY, storedRefreshToken || fbUser.refreshToken || freshToken],
          [USER_KEY, JSON.stringify(mergedUser)],
        ]);

        set({
          token: freshToken,
          refreshToken: storedRefreshToken || fbUser.refreshToken || freshToken,
          user: mergedUser,
          isAuthenticated: true,
          isLoading: false,
        });
        useDiagnosisStore.getState().initializeHistory(fbUser.uid).catch(() => {});
        return;
      }

      // If Firebase session is absent (signed out or fresh install), require explicit login/signup
      await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY]);
      await useDiagnosisStore.getState().clearHistory();
      set({
        token: null,
        refreshToken: null,
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    } catch (error) {
      console.error('Error initializing auth:', error);
      set({
        token: null,
        refreshToken: null,
        user: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },
}));
