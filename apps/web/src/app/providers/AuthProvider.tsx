import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthSessionResponseDto, AuthUserDto, LoginInput, RegisterInput } from '@alumninet/shared';
import { apiRequest, setAccessToken } from '@/shared/api/httpClient';
import { useTenant } from './TenantProvider';

interface AuthContextValue {
  user: AuthUserDto | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<AuthUserDto>;
  register: (input: RegisterInput) => Promise<{ message: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  loginPlatformAdmin: (email: string, password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { tenantSlug } = useTenant();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const session = await apiRequest<AuthSessionResponseDto>('/auth/refresh', {
        method: 'POST',
        skipAuthRefresh: true,
      });
      setAccessToken(session.accessToken);
      setUser(session.user);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    void refreshSession();
  }, [refreshSession, tenantSlug]);

  const login = async (input: LoginInput): Promise<AuthUserDto> => {
    const session = await apiRequest<AuthSessionResponseDto>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRefresh: true,
    });
    setAccessToken(session.accessToken);
    setUser(session.user);
    return session.user;
  };

  const register = async (input: RegisterInput): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRefresh: true,
    });
  };
  const loginPlatformAdmin = useCallback(async (email: string, password: string) => {
    const session = await apiRequest<AuthSessionResponseDto>('/platform/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setAccessToken(session.accessToken);
    setUser(session.user);
  }, []);
  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      isLoading,
      login,
      loginPlatformAdmin,
      register,
      logout,
      refreshSession,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
