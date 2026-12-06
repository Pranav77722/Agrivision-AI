import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DiagnosisRecord, CropType } from '../types';
import { firebaseAuthService, firebaseDbService } from '../services/firebase';
import { diagnosisService } from '../services/diagnosisService';

interface DiagnosisState {
  currentDiagnosis: DiagnosisRecord | null;
  history: DiagnosisRecord[];
  selectedCrop: CropType;
  capturedImageUri: string | null;
  isLoading: boolean;
  isSyncing: boolean;
  deletingId: string | null;
  error: string | null;
  setSelectedCrop: (crop: CropType) => void;
  setCapturedImageUri: (uri: string | null) => void;
  setCurrentDiagnosis: (diagnosis: DiagnosisRecord | null) => void;
  addDiagnosis: (diagnosis: DiagnosisRecord) => Promise<void>;
  updateDiagnosisExplainability: (
    id: string,
    heatmapUri: string,
    focusDescription?: string
  ) => Promise<DiagnosisRecord | null>;
  removeDiagnosis: (id: string, record?: DiagnosisRecord) => Promise<void>;
  syncFromFirebase: () => Promise<void>;
  clearHistory: () => Promise<void>;
  initializeHistory: (uid?: string) => Promise<void>;
}

const HISTORY_STORAGE_PREFIX = '@agrivision_diagnosis_history';

function getStorageKey(uid?: string | null): string {
  const cleanUid = uid || firebaseAuthService.getCurrentUser()?.uid || 'guest';
  return `${HISTORY_STORAGE_PREFIX}_${cleanUid}`;
}

function mergeDiagnosisLists(
  primary: DiagnosisRecord[],
  secondary: DiagnosisRecord[]
): DiagnosisRecord[] {
  const byId = new Map<string, DiagnosisRecord>();
  for (const item of secondary) {
    if (item?.id) byId.set(item.id, item);
  }
  for (const item of primary) {
    if (item?.id) byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
}

export const INITIAL_DEMO_DIAGNOSES: DiagnosisRecord[] = [];

export const useDiagnosisStore = create<DiagnosisState>((set, get) => ({
  currentDiagnosis: null,
  history: [],
  selectedCrop: 'tomato',
  capturedImageUri: null,
  isLoading: false,
  isSyncing: false,
  deletingId: null,
  error: null,

  setSelectedCrop: (crop) => set({ selectedCrop: crop }),
  setCapturedImageUri: (uri) => set({ capturedImageUri: uri }),
  setCurrentDiagnosis: (diagnosis) => set({ currentDiagnosis: diagnosis }),

  addDiagnosis: async (diagnosis) => {
    const updated = mergeDiagnosisLists([diagnosis], get().history);
    set({ history: updated, currentDiagnosis: diagnosis });
    try {
      await AsyncStorage.setItem(getStorageKey(), JSON.stringify(updated));
    } catch (err) {
      console.warn('Failed to save diagnosis history to storage:', err);
    }
    try {
      await firebaseDbService.saveDiagnosis(diagnosis);
    } catch (err) {
      console.warn('Failed to sync diagnosis to Firebase:', err);
    }
  },

  updateDiagnosisExplainability: async (id, heatmapUri, focusDescription) => {
    const existing =
      get().history.find((item) => item.id === id) ||
      (get().currentDiagnosis?.id === id ? get().currentDiagnosis : null);
    if (!existing || !heatmapUri) return null;

    const updatedRecord: DiagnosisRecord = {
      ...existing,
      explainability: {
        ...existing.explainability,
        heatmapUri,
        originalImageUri: existing.explainability?.originalImageUri || existing.imageUri,
        focusDescription:
          focusDescription || existing.explainability?.focusDescription || '',
      },
    };

    const nextHistory = get().history.map((item) =>
      item.id === id ? updatedRecord : item
    );
    const nextCurrent =
      get().currentDiagnosis?.id === id ? updatedRecord : get().currentDiagnosis;

    set({ history: nextHistory, currentDiagnosis: nextCurrent });
    try {
      await AsyncStorage.setItem(getStorageKey(), JSON.stringify(nextHistory));
    } catch (err) {
      console.warn('Failed to update diagnosis heatmap in storage:', err);
    }
    try {
      await firebaseDbService.saveDiagnosis(updatedRecord);
    } catch (err) {
      console.warn('Failed to sync Grad-CAM heatmap to Firebase:', err);
    }
    return updatedRecord;
  },

  removeDiagnosis: async (id, record) => {
    const target = record || get().history.find((item) => item.id === id);
    set({ deletingId: id });
    try {
      if (target) {
        await diagnosisService.deleteDiagnosis(target);
      } else {
        await firebaseDbService.deleteDiagnosis(id);
      }
    } finally {
      const updated = get().history.filter((item) => item.id !== id);
      const current = get().currentDiagnosis;
      const nextCurrent = current?.id === id ? updated[0] || null : current;
      set({ history: updated, currentDiagnosis: nextCurrent, deletingId: null });
      try {
        await AsyncStorage.setItem(getStorageKey(), JSON.stringify(updated));
      } catch (err) {
        console.warn('Failed to remove diagnosis from storage:', err);
      }
    }
  },

  syncFromFirebase: async () => {
    const uid = firebaseAuthService.getCurrentUser()?.uid;
    if (!uid) return;
    set({ isSyncing: true });
    try {
      const remote = await firebaseDbService.getDiagnoses(50);
      if (remote.length > 0) {
        const merged = mergeDiagnosisLists(remote, get().history);
        const current = get().currentDiagnosis || merged[0] || null;
        set({ history: merged, currentDiagnosis: current });
        await AsyncStorage.setItem(getStorageKey(uid), JSON.stringify(merged));
      }
    } catch (err) {
      console.warn('Firebase history sync notice:', err);
    } finally {
      set({ isSyncing: false });
    }
  },

  clearHistory: async () => {
    set({ history: [], currentDiagnosis: null, capturedImageUri: null });
  },

  initializeHistory: async (uid) => {
    const activeUid = uid || firebaseAuthService.getCurrentUser()?.uid;
    const key = getStorageKey(activeUid);
    set({ isLoading: true });
    try {
      const stored = await AsyncStorage.getItem(key);
      let localList: DiagnosisRecord[] = [];
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          localList = parsed;
        }
      }
      set({
        history: localList,
        currentDiagnosis: localList[0] || null,
      });

      if (activeUid) {
        const remote = await firebaseDbService.getDiagnoses(50);
        if (remote.length > 0) {
          const merged = mergeDiagnosisLists(remote, localList);
          set({
            history: merged,
            currentDiagnosis: merged[0] || null,
          });
          await AsyncStorage.setItem(key, JSON.stringify(merged));
        }
      }
    } catch (err) {
      console.warn('Error initializing diagnosis history:', err);
    } finally {
      set({ isLoading: false });
    }
  },
}));
