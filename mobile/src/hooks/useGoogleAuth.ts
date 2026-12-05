import { useCallback, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useRouter } from 'expo-router';
import { authService } from '../services/authService';
import { useAuthStore } from '../store/authStore';

WebBrowser.maybeCompleteAuthSession();

const RAW_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
const RAW_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
const RAW_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';

export const isConfiguredGoogleClientId = (clientId?: string): boolean => {
  if (!clientId) return false;
  const regex = /^\d+-[a-zA-Z0-9_-]{16,}\.apps\.googleusercontent\.com$/;
  return regex.test(clientId.trim());
};

const hasConfiguredClient = isConfiguredGoogleClientId(RAW_WEB_CLIENT_ID);

export function useGoogleAuth() {
  const router = useRouter();
  const loginToStore = useAuthStore((s) => s.login);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [request, , promptAsync] = Google.useIdTokenAuthRequest(
    hasConfiguredClient
      ? {
          clientId: RAW_WEB_CLIENT_ID,
          webClientId: RAW_WEB_CLIENT_ID,
          androidClientId: RAW_ANDROID_CLIENT_ID || undefined,
          iosClientId: RAW_IOS_CLIENT_ID || undefined,
          selectAccount: true,
        }
      : {
          clientId: 'dummy-client-id.apps.googleusercontent.com',
        }
  );

  const handleSuccessAuth = useCallback(
    async (idToken?: string) => {
      if (!idToken) {
        setError('Google sign-in did not complete.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const authData = await authService.loginWithGoogle(idToken);
        await loginToStore(authData.accessToken, authData.refreshToken, authData.user);
        router.replace('/(tabs)');
      } catch (e: any) {
        setError(e?.message || 'Google authentication failed.');
      } finally {
        setLoading(false);
      }
    },
    [loginToStore, router]
  );

  const signInWithGoogle = async () => {
    setError(null);
    if (!hasConfiguredClient || !request) {
      setError('Google Sign-In OAuth client is not configured for this build.');
      return;
    }
    setLoading(true);
    try {
      const result = await promptAsync();
      if (result.type === 'success') {
        const idToken =
          result.params?.id_token ||
          (result as any).authentication?.idToken;
        await handleSuccessAuth(idToken);
      } else if (result.type === 'error') {
        setError(result.error?.message || 'Google sign-in failed.');
        setLoading(false);
      } else {
        setLoading(false);
      }
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed.');
      setLoading(false);
    }
  };

  return {
    signInWithGoogle,
    loading,
    error,
    isReady: Boolean(hasConfiguredClient && request),
    hasConfiguredClient,
  };
}

export default useGoogleAuth;
