import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

const isHtmlResponse = (data: unknown, contentType?: unknown): boolean => {
  if (typeof contentType === 'string' && contentType.toLowerCase().includes('text/html')) {
    return true;
  }
  return typeof data === 'string' && /<!doctype\s+html|<html/i.test(data);
};

const getHealthUrl = (): string => {
  const base = API_BASE_URL.replace(/\/+$/, '');
  return base.endsWith('/api/v1') ? `${base.slice(0, -7)}/health` : `${base}/health`;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ensure cold-sleeping cloud backend (e.g. Voroa) finishes booting before
 * streaming a multi-part image upload.
 */
export async function ensureBackendAwake(maxWaitMs = 45000): Promise<void> {
  const healthUrl = getHealthUrl();
  const startedAt = Date.now();

  while (Date.now() - startedAt < maxWaitMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(healthUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const ct = res.headers.get('content-type') || '';
      const text = await res.text();
      if (res.ok && !isHtmlResponse(text, ct)) {
        return;
      }
      if (!res.ok && res.status !== 502 && res.status !== 503 && res.status !== 504) {
        return;
      }
    } catch {
      // transient wake-up timeout or network hiccup; retry until window expires
    } finally {
      clearTimeout(timer);
    }
    await sleep(3000);
  }
}

export interface MultipartUploadOptions {
  timeoutMs?: number;
  maxAttempts?: number;
  preWake?: boolean;
}

/**
 * Construct a React Native FormData file descriptor with proper extension and MIME type.
 */
export function buildImageFormField(imageUri: string, prefix = 'leaf') {
  const cleanPath = imageUri.split('?')[0];
  const rawName = cleanPath.split('/').pop() || `${prefix}_${Date.now()}.jpg`;
  const filename = rawName.includes('.') ? rawName : `${rawName}.jpg`;
  const match = /\.(\w+)$/.exec(filename);
  const ext = match ? match[1].toLowerCase() : 'jpeg';
  const normalizedExt = ext === 'jpg' ? 'jpeg' : ext;
  const type = ['jpeg', 'png', 'webp', 'heic'].includes(normalizedExt)
    ? `image/${normalizedExt}`
    : 'image/jpeg';
  return { uri: imageUri, name: filename, type };
}

/**
 * Upload multipart/form-data using native React Native fetch() instead of Axios,
 * allowing OkHttp to attach the proper multipart boundary and avoiding XHR
 * timeout/Network Error issues on Android file:// and content:// URIs.
 */
export async function uploadFormDataWithFetch<T = any>(
  path: string,
  buildFormData: () => FormData,
  options: MultipartUploadOptions = {}
): Promise<T> {
  const { timeoutMs = 95000, maxAttempts = 3, preWake = true } = options;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL.replace(/\/+$/, '')}${cleanPath}`;

  if (preWake) {
    await ensureBackendAwake(45000);
  }

  let token: string | null = null;
  try {
    token = await AsyncStorage.getItem('@agrivision_auth_token');
  } catch {
    token = null;
  }

  let lastError: any;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: buildFormData(),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();

      if (isHtmlResponse(rawText, contentType) || [502, 503, 504].includes(res.status)) {
        if (attempt < maxAttempts) {
          console.log(`Server warming up (${res.status}, attempt ${attempt}/${maxAttempts}). Retrying...`);
          await ensureBackendAwake(25000);
          continue;
        }
        throw new Error('Server is waking up. Please try again in a few seconds.');
      }

      let parsed: any = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = { message: rawText };
      }

      if (!res.ok) {
        const err: any = new Error(
          parsed?.detail?.message ||
            (typeof parsed?.detail === 'string' ? parsed.detail : null) ||
            parsed?.message ||
            `Server returned status ${res.status}`
        );
        err.response = { status: res.status, data: parsed };
        throw err;
      }

      return parsed as T;
    } catch (err: any) {
      if (err?.response) {
        throw err;
      }
      lastError =
        err?.name === 'AbortError'
          ? new Error('Diagnosis took longer than expected. Please check your connection and try again.')
          : err;

      if (attempt < maxAttempts) {
        console.warn(`Upload attempt ${attempt}/${maxAttempts} failed (${lastError?.message}). Retrying...`);
        await sleep(2500);
        await ensureBackendAwake(15000);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('Network connection failed.');
}

// Request interceptor to attach bearer token
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      const token = await AsyncStorage.getItem('@agrivision_auth_token');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (e) {
      console.warn('Failed to attach auth token:', e);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor with HTML wake-up guard and graceful error formatting
apiClient.interceptors.response.use(
  (response) => {
    if (isHtmlResponse(response.data, response.headers?.['content-type'])) {
      return Promise.reject(new Error('Server is starting up (HTML interstitial)'));
    }
    return response;
  },
  async (error: AxiosError) => {
    if (error.response?.status === 401) {
      console.warn('Unauthorized 401 encountered, token may be expired');
    }
    return Promise.reject(error);
  }
);

export default apiClient;
