import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  type LoginPayload,
  loginUser,
  type RegisterPayload,
  registerUser,
  type UserProfile,
} from '../api/authApi';
import { secureStorage } from '../api/secureStorage';
import {
  clearTokens,
  configureTokenStorage,
  hydrateTokens,
  setTokens,
  setUnauthorizedHandler,
} from '../api/tokenStore';
import { fetchMyProfile } from '../api/userApi';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  signIn: (payload: LoginPayload) => Promise<void>;
  signUp: (payload: RegisterPayload) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile>;
  setUser: (user: UserProfile) => void;
}

configureTokenStorage(secureStorage);

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<UserProfile | null>(null);

  const resetSession = useCallback(async () => {
    await clearTokens();
    setUser(null);
    setStatus('unauthenticated');
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(async () => {
      setUser(null);
      setStatus('unauthenticated');
      queryClient.clear();
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [queryClient]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      const stored = await hydrateTokens();
      if (!active) {
        return;
      }

      if (!stored) {
        setStatus('unauthenticated');
        return;
      }

      try {
        const profile = await fetchMyProfile();
        if (!active) {
          return;
        }
        setUser(profile);
        setStatus('authenticated');
      } catch {
        if (!active) {
          return;
        }
        await clearTokens();
        setUser(null);
        setStatus('unauthenticated');
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (payload: LoginPayload) => {
    const response = await loginUser(payload);
    await setTokens({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
    });
    setUser(response.user);
    setStatus('authenticated');
  }, []);

  const signUp = useCallback(async (payload: RegisterPayload) => {
    const response = await registerUser(payload);
    await setTokens({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
    });
    setUser(response.user);
    setStatus('authenticated');
  }, []);

  const signOut = useCallback(async () => {
    await resetSession();
  }, [resetSession]);

  const refreshProfile = useCallback(async () => {
    const profile = await fetchMyProfile();
    setUser(profile);
    return profile;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      setUser,
    }),
    [status, user, signIn, signUp, signOut, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider.');
  }
  return context;
}
