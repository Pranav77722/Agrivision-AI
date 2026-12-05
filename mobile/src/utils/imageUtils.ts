import * as ImagePicker from 'expo-image-picker';
import { API_BASE_URL } from '../services/api';
import { DiagnosisRecord } from '../types';

export interface PickedImageResult {
  uri: string;
  width: number;
  height: number;
  fileSize?: number;
}

/**
 * Resolve stored image paths (including relative `/uploads/...` paths) into usable RN Image URIs.
 */
export const resolveMediaUri = (uri?: string | null): string => {
  const clean = String(uri || '').trim();
  if (!clean) return '';

  if (/^(https?:|file:|content:|ph:|assets-library:|data:)/i.test(clean)) {
    return clean;
  }

  const origin = API_BASE_URL.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  if (clean.startsWith('/')) {
    return `${origin}${clean}`;
  }
  if (clean.startsWith('uploads/')) {
    return `${origin}/${clean}`;
  }
  return clean;
};

/**
 * Check whether the diagnosis carries a distinct Grad-CAM overlay image URL.
 */
export const hasDistinctGradCam = (
  diagnosis?: Pick<DiagnosisRecord, 'imageUri' | 'explainability'> | null
): boolean => {
  if (!diagnosis) return false;
  const orig = resolveMediaUri(diagnosis.explainability?.originalImageUri || diagnosis.imageUri);
  const heat = resolveMediaUri(diagnosis.explainability?.heatmapUri);
  if (!heat) return false;
  return heat !== orig || /gradcam|explainability/i.test(heat);
};

export const pickImageFromGallery = async (): Promise<PickedImageResult | null> => {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Gallery permission denied');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.65,
  });

  if (!result.canceled && result.assets && result.assets.length > 0) {
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      fileSize: asset.fileSize,
    };
  }

  return null;
};

export const captureImageWithCamera = async (): Promise<PickedImageResult | null> => {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera permission denied');
  }

  const result = await ImagePicker.launchCameraAsync({
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.65,
  });

  if (!result.canceled && result.assets && result.assets.length > 0) {
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      fileSize: asset.fileSize,
    };
  }

  return null;
};
