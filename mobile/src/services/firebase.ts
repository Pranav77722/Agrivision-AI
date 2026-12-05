import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  signInWithCredential,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithCustomToken,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged,
  Auth,
  User as FirebaseUser,
  // @ts-ignore react-native condition exports getReactNativePersistence
  getReactNativePersistence,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  getDoc,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { DiagnosisRecord, UserProfile, ChatMessage, FarmReport } from '../types';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'agrivision-4223d.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'agrivision-4223d',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'agrivision-4223d.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);

// Initialize Firebase Auth with AsyncStorage persistence for React Native
let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch {
  authInstance = getAuth(app);
}
export const auth: Auth = authInstance;

export const PHONE_ALIAS_DOMAIN = 'phone.agrivision.app';

export function normalizePhoneDigits(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export function normalizePhoneAuthEmail(phone: string): string {
  const digits = normalizePhoneDigits(phone) || '0000000000';
  return `${digits}@${PHONE_ALIAS_DOMAIN}`;
}

export function isSyntheticPhoneEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${PHONE_ALIAS_DOMAIN}`));
}

export function mapFirebaseAuthError(error: any): string {
  const code = String(error?.code || error?.message || '');
  if (code.includes('auth/email-already-in-use')) {
    return 'An account with this email or mobile number already exists. Please log in instead.';
  }
  if (
    code.includes('auth/invalid-credential') ||
    code.includes('auth/wrong-password') ||
    code.includes('auth/user-not-found') ||
    code.includes('INVALID_LOGIN_CREDENTIALS')
  ) {
    return 'Invalid mobile number/email or password. Please check and try again.';
  }
  if (code.includes('auth/weak-password')) {
    return 'Password is too weak. Please choose at least 6 characters.';
  }
  if (code.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (code.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute before trying again.';
  }
  if (code.includes('auth/network-request-failed')) {
    return 'Network error while connecting to Firebase. Please check your internet connection.';
  }
  if (code.includes('auth/user-disabled')) {
    return 'This farmer account has been disabled. Please contact support.';
  }
  return error?.message || 'Authentication failed. Please try again.';
}

// Firestore Collections
export const COLLECTIONS = {
  DIAGNOSES: 'diagnoses',
  USERS: 'users',
  CHATS: 'chats',
  REPORTS: 'reports',
} as const;

export const firebaseAuthService = {
  // Sign in using Google ID token via Firebase GoogleAuthProvider
  signInWithGoogleToken: async (idToken: string): Promise<FirebaseUser | null> => {
    try {
      const credential = GoogleAuthProvider.credential(idToken);
      const userCredential = await signInWithCredential(auth, credential);
      return userCredential.user;
    } catch (e) {
      console.warn('Firebase Google credential sign in error:', e);
      return null;
    }
  },

  // Email and password sign-in
  loginWithEmail: async (email: string, pass: string): Promise<FirebaseUser> => {
    const userCredential = await signInWithEmailAndPassword(auth, email.trim(), pass);
    return userCredential.user;
  },

  // Email and password registration
  registerWithEmail: async (
    email: string,
    pass: string,
    displayName?: string
  ): Promise<FirebaseUser> => {
    const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (displayName && displayName.trim()) {
      try {
        await updateProfile(userCredential.user, { displayName: displayName.trim() });
      } catch (e) {
        console.warn('Firebase updateProfile notice:', e);
      }
    }
    return userCredential.user;
  },

  // Custom token sign-in (bridged from backend login)
  loginWithCustomToken: async (customToken: string): Promise<FirebaseUser> => {
    const userCredential = await signInWithCustomToken(auth, customToken);
    return userCredential.user;
  },

  // Send Firebase Password Reset Email
  sendPasswordReset: async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, email.trim());
  },

  // Get fresh Firebase ID token for backend verification
  getIdToken: async (forceRefresh = false): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  },

  // Wait for persisted Firebase Auth session on startup
  waitForAuthReady: (timeoutMs = 3000): Promise<FirebaseUser | null> => {
    if (auth.currentUser) {
      return Promise.resolve(auth.currentUser);
    }
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          unsubscribe();
          resolve(auth.currentUser);
        }
      }, timeoutMs);

      const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          unsubscribe();
          resolve(fbUser);
        }
      });
    });
  },

  // Sign out
  logout: async (): Promise<void> => {
    await signOut(auth);
  },

  // Get current authenticated user
  getCurrentUser: (): FirebaseUser | null => {
    return auth.currentUser;
  },

  // Subscribe to auth state changes
  onAuthChange: (callback: (user: FirebaseUser | null) => void) => {
    return onAuthStateChanged(auth, callback);
  },
};

export const firebaseDbService = {
  // Save or update Diagnosis in Firestore under authenticated owner uid
  saveDiagnosis: async (diagnosis: DiagnosisRecord): Promise<void> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const docRef = doc(db, COLLECTIONS.DIAGNOSES, diagnosis.id);
      await Promise.race([
        setDoc(
          docRef,
          {
            ...diagnosis,
            userId: uid,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
      ]);
    } catch (e) {
      console.warn('Firebase saveDiagnosis notice:', e);
    }
  },

  // Fetch recent diagnoses belonging to the signed-in farmer
  getDiagnoses: async (count = 20): Promise<DiagnosisRecord[]> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    try {
      const q = query(
        collection(db, COLLECTIONS.DIAGNOSES),
        where('userId', '==', uid),
        limit(count)
      );
      const snapshot = await Promise.race([
        getDocs(q),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
      ]);
      const records: DiagnosisRecord[] = [];
      snapshot.forEach((d) => {
        records.push(d.data() as DiagnosisRecord);
      });
      return records.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    } catch (e) {
      console.warn('Firebase getDiagnoses fallback:', e);
      return [];
    }
  },

  // Fetch User Profile from Firestore users/{uid}
  getUserProfile: async (uid: string): Promise<UserProfile | null> => {
    if (!uid) return null;
    try {
      const docRef = doc(db, COLLECTIONS.USERS, uid);
      const snap = await Promise.race([
        getDoc(docRef),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
      ]);
      if (snap.exists()) {
        return snap.data() as UserProfile;
      }
      return null;
    } catch (e) {
      console.warn('Firebase getUserProfile notice:', e);
      return null;
    }
  },

  // Save User Profile in Firestore enforcing uid == docId for security rules
  saveUserProfile: async (user: UserProfile): Promise<void> => {
    const ownerUid = auth.currentUser?.uid || user.id;
    if (!ownerUid) return;
    try {
      const docRef = doc(db, COLLECTIONS.USERS, ownerUid);
      const payload = {
        ...user,
        id: ownerUid,
        email: isSyntheticPhoneEmail(user.email) ? '' : user.email || '',
        updatedAt: new Date().toISOString(),
      };
      await Promise.race([
        setDoc(docRef, payload, { merge: true }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
      ]);
    } catch (e: any) {
      console.warn('Firebase saveUserProfile notice:', e?.message || e);
    }
  },

  // Save Chat Message in Firestore under authenticated owner uid
  saveChatMessage: async (message: ChatMessage): Promise<void> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const docRef = doc(db, COLLECTIONS.CHATS, message.id);
      await setDoc(docRef, { ...message, userId: uid }, { merge: true });
    } catch (e) {
      console.warn('Firebase saveChatMessage fallback:', e);
    }
  },

  // Save Farm Report in Firestore under authenticated owner uid
  saveReport: async (report: FarmReport): Promise<void> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const docRef = doc(db, COLLECTIONS.REPORTS, report.id);
      await setDoc(docRef, { ...report, userId: uid }, { merge: true });
    } catch (e) {
      console.warn('Firebase saveReport fallback:', e);
    }
  },
};

export default firebaseDbService;
