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
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  limit,
} from 'firebase/firestore';
import {
  DiagnosisRecord,
  UserProfile,
  ChatMessage,
  ChatSession,
  FarmReport,
  SeverityClass,
} from '../types';
import { resolveMediaUri } from '../utils/imageUtils';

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

const CHAT_SESSIONS_CACHE_PREFIX = '@agrivision_chat_sessions_';
const LEGACY_CHAT_SESSION_ID = 'legacy-chat-history';

function sanitizeChatMessagesForStorage(messages: ChatMessage[]): ChatMessage[] {
  return (messages || []).map((m) => ({
    id: String(m.id || ''),
    sender: m.sender === 'user' ? 'user' : 'assistant',
    text: String(m.text || ''),
    timestamp: String(m.timestamp || new Date().toISOString()),
    ...(m.audioUri ? { audioUri: String(m.audioUri) } : {}),
    ...(m.language ? { language: String(m.language) } : {}),
    ...(m.sourceTag ? { sourceTag: String(m.sourceTag) } : {}),
    ...(m.status ? { status: m.status } : {}),
  }));
}

function getChatSessionsCacheKey(uid?: string | null): string {
  return `${CHAT_SESSIONS_CACHE_PREFIX}${uid || 'guest'}`;
}

async function readCachedChatSessions(uid?: string | null): Promise<ChatSession[]> {
  try {
    const raw = await AsyncStorage.getItem(getChatSessionsCacheKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatSession[]) : [];
  } catch {
    return [];
  }
}

async function writeCachedChatSessions(
  uid: string | null | undefined,
  sessions: ChatSession[]
): Promise<void> {
  try {
    const sorted = [...sessions]
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
      .slice(0, 40);
    await AsyncStorage.setItem(getChatSessionsCacheKey(uid), JSON.stringify(sorted));
  } catch {
    // Non-fatal local cache write error
  }
}

function normalizeSeverity(raw: any, isHealthy: boolean): SeverityClass {
  if (isHealthy) return 'healthy';
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'healthy' || s === 'none') return 'healthy';
  if (s === 'mild' || s === 'low') return 'mild';
  if (s === 'severe' || s === 'high') return 'severe';
  if (s === 'critical') return 'critical';
  return 'moderate';
}

function normalizeFirestoreDiagnosis(raw: any): DiagnosisRecord {
  const diseaseName = String(raw.diseaseName || raw.predictedDisease || 'Crop Disease');
  const isHealthy = Boolean(
    raw.isHealthy ?? diseaseName.toLowerCase().includes('healthy')
  );
  const rawConf = Number(raw.confidence ?? 85);
  const confidence = rawConf > 0 && rawConf <= 1 ? Math.round(rawConf * 1000) / 10 : rawConf;
  const imageUri = resolveMediaUri(
    raw.imageUri || raw.imageUrl || raw.image_url || raw.explainability?.originalImageUri || ''
  );
  const heatmapUri =
    resolveMediaUri(
      raw.explainability?.heatmapUri || raw.explainabilityUrl || raw.explainability_url || ''
    ) || imageUri;
  const originalImageUri =
    resolveMediaUri(raw.explainability?.originalImageUri || imageUri) || imageUri;
  const sevObj = typeof raw.severity === 'object' && raw.severity !== null ? raw.severity : null;
  const sevClass = normalizeSeverity(sevObj?.severityClass ?? raw.severity, isHealthy);
  const diseasedPct = Number(
    sevObj?.diseasedAreaPercent ?? raw.severityPercentage ?? (isHealthy ? 0 : 25)
  );

  const rawExplainability =
    typeof raw.explainability === 'object' && raw.explainability !== null
      ? raw.explainability
      : null;

  const recObj = raw.recommendations || {};
  return {
    id: String(raw.id),
    crop: String(raw.crop || raw.cropType || 'crop').toLowerCase(),
    imageUri,
    diseaseName,
    pathogen: raw.pathogen || recObj.pathogen || '',
    isHealthy,
    confidence,
    severity: sevObj || {
      healthyAreaPercent: Math.max(0, Math.round((100 - diseasedPct) * 10) / 10),
      diseasedAreaPercent: diseasedPct,
      severityClass: sevClass,
      urgencyWindow: recObj.urgency_window || (isHealthy ? 'None' : 'Within 48 Hours'),
    },
    ensemble: raw.ensemble || {
      consensusClass: diseaseName,
      consensusConfidence: confidence,
      agreementRate: confidence,
      isHighAgreement: confidence >= 80,
      models: [
        {
          modelName: String(raw.modelVersion || 'Agrivision Hybrid AI'),
          predictedClass: diseaseName,
          confidence,
          weight: 1,
        },
      ],
    },
    explainability: {
      heatmapUri,
      originalImageUri,
      focusDescription:
        rawExplainability?.focusDescription ||
        (isHealthy
          ? 'Healthy plant structure with uniform foliage color.'
          : 'Detected affected areas highlighted for visual verification.'),
      attentionRegions:
        Array.isArray(rawExplainability?.attentionRegions) &&
        rawExplainability.attentionRegions.length > 0
          ? rawExplainability.attentionRegions
          : [{ label: isHealthy ? 'Healthy Tissue' : 'Primary Lesion', score: 0.9 }],
    },
    symptoms: Array.isArray(raw.symptoms)
      ? raw.symptoms
      : Array.isArray(recObj.symptoms)
      ? recObj.symptoms
      : [],
    recommendations: {
      organic: recObj.organic || recObj.organic_control || [],
      chemical: recObj.chemical || recObj.chemical_control || [],
      cultural: recObj.cultural || recObj.cultural_practices || [],
      safety: recObj.safety || [],
      dosage: String(recObj.dosage || 'Consult package label'),
      intervalDays: Number(recObj.intervalDays ?? recObj.interval_days ?? 10),
    },
    createdAt: String(raw.createdAt || new Date().toISOString()),
    notes: raw.notes,
  };
}

export const firebaseAuthService = {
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

  loginWithEmail: async (email: string, pass: string): Promise<FirebaseUser> => {
    const userCredential = await signInWithEmailAndPassword(auth, email.trim(), pass);
    return userCredential.user;
  },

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

  loginWithCustomToken: async (customToken: string): Promise<FirebaseUser> => {
    const userCredential = await signInWithCustomToken(auth, customToken);
    return userCredential.user;
  },

  sendPasswordReset: async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, email.trim());
  },

  getIdToken: async (forceRefresh = false): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  },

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

  logout: async (): Promise<void> => {
    await signOut(auth);
  },

  getCurrentUser: (): FirebaseUser | null => {
    return auth.currentUser;
  },

  onAuthChange: (callback: (user: FirebaseUser | null) => void) => {
    return onAuthStateChanged(auth, callback);
  },
};

export const firebaseDbService = {
  // Save or update Diagnosis in Firestore under authenticated owner uid
  saveDiagnosis: async (diagnosis: DiagnosisRecord): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!uid || !diagnosis?.id) return false;
    try {
      const docRef = doc(db, COLLECTIONS.DIAGNOSES, diagnosis.id);
      const nowIso = new Date().toISOString();
      await Promise.race([
        setDoc(
          docRef,
          {
            ...diagnosis,
            userId: uid,
            predictedDisease: diagnosis.diseaseName,
            cropType: diagnosis.crop,
            imageUrl: diagnosis.imageUri,
            explainabilityUrl: diagnosis.explainability?.heatmapUri || diagnosis.imageUri,
            createdAt: diagnosis.createdAt || nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        ),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 4000)),
      ]);
      return true;
    } catch (e) {
      console.warn('Firebase saveDiagnosis notice:', e);
      return false;
    }
  },

  // Fetch diagnoses belonging to the signed-in farmer
  getDiagnoses: async (count = 50): Promise<DiagnosisRecord[]> => {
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
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 4000)),
      ]);
      const records: DiagnosisRecord[] = [];
      snapshot.forEach((d) => {
        records.push(normalizeFirestoreDiagnosis({ id: d.id, ...d.data() }));
      });
      return records.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    } catch (e) {
      console.warn('Firebase getDiagnoses fallback:', e);
      return [];
    }
  },

  // Delete Diagnosis document from Firestore
  deleteDiagnosis: async (id: string): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!uid || !id) return false;
    try {
      const docRef = doc(db, COLLECTIONS.DIAGNOSES, id);
      await Promise.race([
        deleteDoc(docRef),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore delete timeout')), 4000)),
      ]);
      return true;
    } catch (e) {
      console.warn('Firebase deleteDiagnosis notice:', e);
      return false;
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

  // Save User Profile in Firestore enforcing uid == docId
  saveUserProfile: async (user: UserProfile): Promise<boolean> => {
    const ownerUid = auth.currentUser?.uid || user.id;
    if (!ownerUid) return false;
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
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
      ]);
      return true;
    } catch (e: any) {
      console.warn('Firebase saveUserProfile notice:', e?.message || e);
      return false;
    }
  },

  // Save & load Chat Messages & Chat Sessions in Firestore under authenticated owner uid
  saveChatMessage: async (message: ChatMessage): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!uid || !message?.id) return false;
    try {
      const [cleanMessage] = sanitizeChatMessagesForStorage([message]);
      const docRef = doc(db, COLLECTIONS.CHATS, message.id);
      await setDoc(docRef, { ...cleanMessage, userId: uid }, { merge: true });
      return true;
    } catch (e) {
      console.warn('Firebase saveChatMessage fallback:', e);
      return false;
    }
  },

  getChats: async (count = 50): Promise<ChatMessage[]> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    try {
      const q = query(
        collection(db, COLLECTIONS.CHATS),
        where('userId', '==', uid),
        limit(count)
      );
      const snapshot = await Promise.race([
        getDocs(q),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
      ]);
      const items: ChatMessage[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        if (data?.docType !== 'session' && data?.sender && data?.text) {
          items.push(data as ChatMessage);
        }
      });
      return items.sort(
        (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
      );
    } catch (e) {
      console.warn('Firebase getChats notice:', e);
      return [];
    }
  },

  saveChatSession: async (session: ChatSession): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!session?.id) return false;

    const cleanSession: ChatSession = {
      id: String(session.id),
      title: String(session.title || 'Kisan AI Chat').slice(0, 120),
      language: String(session.language || 'mr'),
      preview: String(session.preview || '').slice(0, 180),
      messages: sanitizeChatMessagesForStorage(session.messages),
      createdAt: String(session.createdAt || new Date().toISOString()),
      updatedAt: String(session.updatedAt || new Date().toISOString()),
    };

    const existing = await readCachedChatSessions(uid);
    const mergedCache = [
      cleanSession,
      ...existing.filter((item) => item.id !== cleanSession.id),
    ];
    await writeCachedChatSessions(uid, mergedCache);

    if (!uid) return true;
    try {
      const docRef = doc(db, COLLECTIONS.CHATS, cleanSession.id);
      await setDoc(
        docRef,
        {
          ...cleanSession,
          docType: 'session',
          userId: uid,
        },
        { merge: true }
      );
      return true;
    } catch (e) {
      console.warn('Firebase saveChatSession fallback:', e);
      return false;
    }
  },

  getChatSessions: async (count = 30): Promise<ChatSession[]> => {
    const uid = auth.currentUser?.uid;
    const cached = await readCachedChatSessions(uid);
    if (!uid) {
      return cached.slice(0, count);
    }

    try {
      const q = query(
        collection(db, COLLECTIONS.CHATS),
        where('userId', '==', uid),
        limit(80)
      );
      const snapshot = await Promise.race([
        getDocs(q),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3500)),
      ]);

      const remoteSessions: ChatSession[] = [];
      const legacyMessages: ChatMessage[] = [];

      snapshot.forEach((d) => {
        const data = d.data() as Record<string, any>;
        if (data?.docType === 'session' && Array.isArray(data.messages)) {
          remoteSessions.push({
            id: String(data.id || d.id),
            title: String(data.title || 'Kisan AI Chat'),
            language: String(data.language || 'mr'),
            preview: String(data.preview || ''),
            messages: sanitizeChatMessagesForStorage(data.messages as ChatMessage[]),
            createdAt: String(data.createdAt || new Date().toISOString()),
            updatedAt: String(data.updatedAt || data.createdAt || new Date().toISOString()),
          });
        } else if (data?.sender && data?.text) {
          legacyMessages.push(data as ChatMessage);
        }
      });

      if (legacyMessages.length > 0) {
        const sortedLegacy = sanitizeChatMessagesForStorage(legacyMessages).sort(
          (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
        );
        const firstUserMsg = sortedLegacy.find((m) => m.sender === 'user');
        const lastMsg = sortedLegacy[sortedLegacy.length - 1];
        const rawTitle = firstUserMsg?.text || lastMsg?.text || 'Previous Chat History';
        remoteSessions.push({
          id: LEGACY_CHAT_SESSION_ID,
          title: rawTitle.length > 52 ? `${rawTitle.slice(0, 52)}...` : rawTitle,
          language: lastMsg?.language || 'mr',
          preview: lastMsg?.text.slice(0, 96) || '',
          messages: sortedLegacy,
          createdAt: sortedLegacy[0]?.timestamp || new Date().toISOString(),
          updatedAt: lastMsg?.timestamp || new Date().toISOString(),
        });
      }

      const byId = new Map<string, ChatSession>();
      for (const s of cached) {
        byId.set(s.id, s);
      }
      for (const s of remoteSessions) {
        const prev = byId.get(s.id);
        const prevTime = prev ? new Date(prev.updatedAt || 0).getTime() : 0;
        const nextTime = new Date(s.updatedAt || 0).getTime();
        if (!prev || nextTime >= prevTime || s.messages.length >= prev.messages.length) {
          byId.set(s.id, s);
        }
      }

      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
      await writeCachedChatSessions(uid, merged);
      return merged.slice(0, count);
    } catch (e) {
      console.warn('Firebase getChatSessions notice:', e);
      return cached.slice(0, count);
    }
  },

  deleteChatSession: async (sessionId: string): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!sessionId) return false;

    const cached = await readCachedChatSessions(uid);
    await writeCachedChatSessions(
      uid,
      cached.filter((item) => item.id !== sessionId)
    );

    if (!uid) return true;
    try {
      if (sessionId === LEGACY_CHAT_SESSION_ID) {
        const q = query(
          collection(db, COLLECTIONS.CHATS),
          where('userId', '==', uid),
          limit(100)
        );
        const snapshot = await getDocs(q);
        await Promise.all(
          snapshot.docs
            .filter((d) => d.data()?.docType !== 'session')
            .map((d) => deleteDoc(doc(db, COLLECTIONS.CHATS, d.id)))
        );
        return true;
      }

      await deleteDoc(doc(db, COLLECTIONS.CHATS, sessionId));
      return true;
    } catch (e) {
      console.warn('Firebase deleteChatSession notice:', e);
      return false;
    }
  },

  // Save, list & delete Farm Reports in Firestore under authenticated owner uid
  saveReport: async (report: FarmReport): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!uid || !report?.id) return false;
    try {
      const docRef = doc(db, COLLECTIONS.REPORTS, report.id);
      const cleanPayload = {
        id: report.id,
        diagnosisId: report.diagnosisId,
        farmerName: report.farmerName,
        crop: report.crop,
        disease: report.disease,
        confidence: report.confidence,
        severity: report.severity,
        generatedDate: report.generatedDate,
        userId: uid,
      };
      await setDoc(docRef, cleanPayload, { merge: true });
      return true;
    } catch (e) {
      console.warn('Firebase saveReport fallback:', e);
      return false;
    }
  },

  getReports: async (count = 20): Promise<FarmReport[]> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    try {
      const q = query(
        collection(db, COLLECTIONS.REPORTS),
        where('userId', '==', uid),
        limit(count)
      );
      const snapshot = await Promise.race([
        getDocs(q),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
      ]);
      const items: FarmReport[] = [];
      snapshot.forEach((d) => items.push(d.data() as FarmReport));
      return items.sort(
        (a, b) => new Date(b.generatedDate || 0).getTime() - new Date(a.generatedDate || 0).getTime()
      );
    } catch (e) {
      console.warn('Firebase getReports notice:', e);
      return [];
    }
  },

  deleteReport: async (id: string): Promise<boolean> => {
    const uid = auth.currentUser?.uid;
    if (!uid || !id) return false;
    try {
      await deleteDoc(doc(db, COLLECTIONS.REPORTS, id));
      return true;
    } catch (e) {
      console.warn('Firebase deleteReport notice:', e);
      return false;
    }
  },
};

export default firebaseDbService;
