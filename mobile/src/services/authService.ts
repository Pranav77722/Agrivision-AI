import { apiClient } from './api';
import { UserProfile } from '../types';
import {
  firebaseAuthService,
  firebaseDbService,
  isSyntheticPhoneEmail,
  mapFirebaseAuthError,
  normalizePhoneAuthEmail,
} from './firebase';
import { useLanguageStore } from '../store/languageStore';

export interface LoginPayload {
  usernameOrPhone?: string;
  phoneOrEmail?: string;
  password: string;
}

export interface RegisterPayload {
  fullName: string;
  phoneNumber: string;
  email?: string;
  password: string;
  village: string;
  district: string;
  state: string;
  totalAcres?: number;
  primaryCrops?: string[];
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserProfile;
}

function mapBackendUserToProfile(
  d: any,
  firebaseUid: string,
  existing?: Partial<UserProfile> | null
): UserProfile {
  const backendUser = d?.user || d || {};
  const profile = backendUser.profile || {};
  const rawEmail = backendUser.email || existing?.email || '';
  return {
    id: firebaseUid || String(backendUser.id || existing?.id || ''),
    fullName:
      existing?.fullName ||
      backendUser.full_name ||
      backendUser.fullName ||
      'Farmer',
    phoneNumber:
      existing?.phoneNumber ||
      backendUser.phone ||
      backendUser.phoneNumber ||
      '',
    email: isSyntheticPhoneEmail(rawEmail) ? '' : rawEmail,
    village: profile.village || existing?.village || 'Gunjalwadi',
    district: profile.district || existing?.district || 'Sangamner, Ahilyanagar',
    state: profile.state || existing?.state || 'Maharashtra',
    totalAcres:
      existing?.totalAcres ||
      (profile.farm_area_hectares ? Math.round(profile.farm_area_hectares * 2.471 * 10) / 10 : 5),
    primaryCrops: profile.primary_crops?.length
      ? profile.primary_crops
      : existing?.primaryCrops?.length
      ? existing.primaryCrops
      : ['Tomato', 'Wheat'],
    createdAt: existing?.createdAt || backendUser.created_at || new Date().toISOString(),
  };
}

export const authService = {
  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const identifier = (payload.phoneOrEmail || payload.usernameOrPhone || '').trim();
    if (!identifier || !payload.password) {
      throw new Error('Please enter your mobile number or email and password.');
    }

    const isEmail = identifier.includes('@');
    let fbUser = null;
    let backendData: any = null;
    let firebaseError: any = null;

    // 1. Try direct Firebase Authentication first
    try {
      const targetEmail = isEmail ? identifier : normalizePhoneAuthEmail(identifier);
      fbUser = await firebaseAuthService.loginWithEmail(targetEmail, payload.password);
    } catch (err: any) {
      firebaseError = err;
    }

    // 2. If phone-linked real-email user or legacy backend account, authenticate via backend bridge
    if (!fbUser) {
      try {
        const res = await apiClient.post<any>(
          '/auth/login',
          {
            phoneOrEmail: identifier,
            phone: identifier,
            password: payload.password,
          },
          { timeout: 15000 }
        );
        backendData = res.data;

        if (backendData?.firebase_custom_token) {
          fbUser = await firebaseAuthService.loginWithCustomToken(
            backendData.firebase_custom_token
          );
        } else if (backendData?.user?.email && !isSyntheticPhoneEmail(backendData.user.email)) {
          try {
            fbUser = await firebaseAuthService.loginWithEmail(
              backendData.user.email,
              payload.password
            );
          } catch {
            // Keep backend session even if Firebase email password differs on migrated account
          }
        }
      } catch (backendErr: any) {
        const detail = backendErr?.response?.data?.detail;
        if (detail) {
          throw new Error(typeof detail === 'string' ? detail : 'Invalid phone number/email or password.');
        }
        if (firebaseError) {
          throw new Error(mapFirebaseAuthError(firebaseError));
        }
        throw new Error('Unable to sign in. Please verify your credentials and connection.');
      }
    }

    if (!fbUser && !backendData) {
      throw new Error(mapFirebaseAuthError(firebaseError));
    }

    const fbUid = fbUser?.uid || String(backendData?.firebase_uid || backendData?.user?.id || '');
    const idToken = fbUser ? await fbUser.getIdToken() : '';

    // 3. Hydrate profile from Firestore users/{uid}
    const firestoreProfile = fbUid ? await firebaseDbService.getUserProfile(fbUid) : null;

    // 4. Exchange Firebase ID token with backend if we haven't already hit backend
    if (!backendData && idToken) {
      try {
        const currentLang = useLanguageStore.getState().currentLanguage || 'en';
        const res = await apiClient.post<any>(
          '/auth/firebase-login',
          {
            id_token: idToken,
            full_name: firestoreProfile?.fullName || fbUser?.displayName || undefined,
            phone: firestoreProfile?.phoneNumber || undefined,
            email: isEmail ? identifier : firestoreProfile?.email || undefined,
            preferred_language: currentLang,
            village: firestoreProfile?.village,
            district: firestoreProfile?.district,
            state: firestoreProfile?.state,
            total_acres: firestoreProfile?.totalAcres,
            primary_crops: firestoreProfile?.primaryCrops,
          },
          { timeout: 12000 }
        );
        backendData = res.data;
      } catch (syncErr) {
        console.warn('Backend session sync deferred:', syncErr);
      }
    }

    const baseSeed: Partial<UserProfile> = {
      id: fbUid,
      fullName:
        firestoreProfile?.fullName ||
        fbUser?.displayName ||
        (isEmail ? identifier.split('@')[0] : 'Farmer'),
      phoneNumber:
        firestoreProfile?.phoneNumber || (!isEmail ? identifier : ''),
      email:
        firestoreProfile?.email ||
        (isEmail ? identifier : !isSyntheticPhoneEmail(fbUser?.email) ? fbUser?.email || '' : ''),
      village: firestoreProfile?.village,
      district: firestoreProfile?.district,
      state: firestoreProfile?.state,
      totalAcres: firestoreProfile?.totalAcres,
      primaryCrops: firestoreProfile?.primaryCrops,
      createdAt: firestoreProfile?.createdAt,
    };

    const user = mapBackendUserToProfile(backendData, fbUid, baseSeed);
    await firebaseDbService.saveUserProfile(user);

    return {
      accessToken: backendData?.access_token || idToken,
      refreshToken: backendData?.refresh_token || fbUser?.refreshToken || idToken,
      user,
    };
  },

  register: async (payload: RegisterPayload): Promise<AuthResponse> => {
    const trimmedEmail = payload.email?.trim() || '';
    const authEmail = trimmedEmail || normalizePhoneAuthEmail(payload.phoneNumber);
    let fbUser;

    try {
      fbUser = await firebaseAuthService.registerWithEmail(
        authEmail,
        payload.password,
        payload.fullName
      );
    } catch (err: any) {
      throw new Error(mapFirebaseAuthError(err));
    }

    const idToken = await fbUser.getIdToken();
    const baseProfile: UserProfile = {
      id: fbUser.uid,
      fullName: payload.fullName.trim(),
      phoneNumber: payload.phoneNumber.trim(),
      email: trimmedEmail,
      village: payload.village.trim() || 'Gunjalwadi',
      district: payload.district.trim() || 'Sangamner, Ahilyanagar',
      state: payload.state.trim() || 'Maharashtra',
      totalAcres: payload.totalAcres || 5,
      primaryCrops:
        payload.primaryCrops && payload.primaryCrops.length > 0
          ? payload.primaryCrops
          : ['Tomato', 'Wheat'],
      createdAt: new Date().toISOString(),
    };

    await firebaseDbService.saveUserProfile(baseProfile);

    let backendData: any = null;
    try {
      const currentLang = useLanguageStore.getState().currentLanguage || 'en';
      const response = await apiClient.post<any>(
        '/auth/firebase-login',
        {
          id_token: idToken,
          full_name: baseProfile.fullName,
          phone: baseProfile.phoneNumber,
          email: trimmedEmail || undefined,
          password: payload.password,
          village: baseProfile.village,
          district: baseProfile.district,
          state: baseProfile.state,
          total_acres: baseProfile.totalAcres,
          primary_crops: baseProfile.primaryCrops,
          preferred_language: currentLang,
        },
        { timeout: 15000 }
      );
      backendData = response.data;
    } catch (e) {
      console.warn('Backend signup sync deferred cleanly (Firebase account created):', e);
    }

    const finalUser = backendData
      ? mapBackendUserToProfile(backendData, fbUser.uid, baseProfile)
      : baseProfile;

    return {
      accessToken: backendData?.access_token || idToken,
      refreshToken: backendData?.refresh_token || fbUser.refreshToken || idToken,
      user: finalUser,
    };
  },

  loginWithGoogle: async (googleIdToken: string): Promise<AuthResponse> => {
    if (!googleIdToken) {
      throw new Error('Google sign-in did not return an ID token.');
    }
    const fbUser = await firebaseAuthService.signInWithGoogleToken(googleIdToken);
    if (!fbUser) {
      throw new Error('Firebase Google sign-in failed. Please verify OAuth configuration.');
    }
    const firebaseIdToken = await fbUser.getIdToken();
    const currentLang = useLanguageStore.getState().currentLanguage || 'en';
    const fsProfile = await firebaseDbService.getUserProfile(fbUser.uid);

    let backendData: any = null;
    try {
      const res = await apiClient.post<any>(
        '/auth/firebase-login',
        {
          id_token: firebaseIdToken,
          full_name: fsProfile?.fullName || fbUser.displayName || undefined,
          phone: fsProfile?.phoneNumber || fbUser.phoneNumber || undefined,
          email: fbUser.email || undefined,
          preferred_language: currentLang,
          village: fsProfile?.village,
          district: fsProfile?.district,
          state: fsProfile?.state,
        },
        { timeout: 15000 }
      );
      backendData = res.data;
    } catch (syncErr) {
      console.warn('Backend Google session sync deferred:', syncErr);
    }

    const user = mapBackendUserToProfile(backendData, fbUser.uid, {
      id: fbUser.uid,
      fullName: fsProfile?.fullName || fbUser.displayName || 'Farmer',
      phoneNumber: fsProfile?.phoneNumber || fbUser.phoneNumber || '',
      email: fbUser.email || fsProfile?.email || '',
      village: fsProfile?.village,
      district: fsProfile?.district,
      state: fsProfile?.state,
      totalAcres: fsProfile?.totalAcres,
      primaryCrops: fsProfile?.primaryCrops,
      createdAt: fsProfile?.createdAt,
    });
    await firebaseDbService.saveUserProfile(user);

    return {
      accessToken: backendData?.access_token || firebaseIdToken,
      refreshToken: backendData?.refresh_token || fbUser.refreshToken || firebaseIdToken,
      user,
    };
  },

  sendPasswordReset: async (
    identifier: string
  ): Promise<{ dispatched: boolean; message: string }> => {
    const clean = (identifier || '').trim();
    if (!clean) {
      throw new Error('Please enter your registered email address.');
    }

    if (clean.includes('@')) {
      try {
        await firebaseAuthService.sendPasswordReset(clean);
        return {
          dispatched: true,
          message: `Password reset email sent to ${clean}. Please check your inbox and spam folder.`,
        };
      } catch (err: any) {
        throw new Error(mapFirebaseAuthError(err));
      }
    }

    try {
      const res = await apiClient.post<any>(
        '/auth/password-reset-request',
        { identifier: clean },
        { timeout: 12000 }
      );
      return {
        dispatched: Boolean(res.data?.dispatched),
        message:
          res.data?.message ||
          'Enter your registered email address so Firebase can send a password reset link.',
      };
    } catch {
      throw new Error(
        'Please enter your registered email address (e.g. farmer@gmail.com) to receive a Firebase password reset link.'
      );
    }
  },

  getCurrentUser: async (): Promise<UserProfile> => {
    const fbUser = firebaseAuthService.getCurrentUser();
    if (fbUser) {
      const fsProfile = await firebaseDbService.getUserProfile(fbUser.uid);
      if (fsProfile) return fsProfile;
    }
    const response = await apiClient.get<any>('/auth/me');
    return mapBackendUserToProfile(response.data, fbUser?.uid || '');
  },
};
