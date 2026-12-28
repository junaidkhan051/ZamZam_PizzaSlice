import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export interface CustomerProfile {
  id: string;
  uid: string;
  name: string;
  email: string;
  displayName: string;
  role: 'customer' | 'manager' | 'admin';
  phone?: string;
  defaultAddress?: string;
  nearbyLandmark?: string;
  loyaltyPoints?: number;
}

interface AuthResponse {
  user: Omit<CustomerProfile, 'uid'>;
}

interface AuthContextValue {
  user: CustomerProfile | null;
  profile: CustomerProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  isManager: boolean;
  isStaff: boolean;
  isSignInModalOpen: boolean;
  signInReason: string;
  authError: string | null;
  openSignInModal: (reason?: string) => void;
  closeSignInModal: () => void;
  login: (email: string, password: string) => Promise<CustomerProfile | null>;
  register: (name: string, email: string, password: string, phone?: string) => Promise<CustomerProfile | null>;
  signOut: () => Promise<void>;
  updateProfileDefaults: (updates: {
    phone?: string;
    defaultAddress?: string;
    nearbyLandmark?: string;
    displayName?: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeUser(user: AuthResponse['user']): CustomerProfile {
  return { ...user, uid: user.id, displayName: user.displayName || user.name };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [signInReason, setSignInReason] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<AuthResponse>('/api/auth/me')
      .then((data) => {
        if (!cancelled) setUser(normalizeUser(data.user));
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => { cancelled = true; };
  }, []);

  const openSignInModal = useCallback((reason?: string) => {
    setAuthError(null);
    setSignInReason(reason || '');
    setIsSignInModalOpen(true);
  }, []);

  const closeSignInModal = useCallback(() => {
    setAuthError(null);
    setIsSignInModalOpen(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      const data = await apiFetch<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const nextUser = normalizeUser(data.user);
      setUser(nextUser);
      setIsSignInModalOpen(false);
      return nextUser;
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not sign in. Please try again.');
      return null;
    }
  }, []);

  const register = useCallback(async (name: string, email: string, password: string, phone = '') => {
    setAuthError(null);
    try {
      const data = await apiFetch<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, phone }),
      });
      const nextUser = normalizeUser(data.user);
      setUser(nextUser);
      setIsSignInModalOpen(false);
      return nextUser;
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not create account. Please try again.');
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined);
    setUser(null);
  }, []);

  const updateProfileDefaults = useCallback(async (updates: {
    phone?: string;
    defaultAddress?: string;
    nearbyLandmark?: string;
    displayName?: string;
  }) => {
    const data = await apiFetch<AuthResponse>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    setUser(normalizeUser(data.user));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile: user,
        authReady,
        isAdmin: user?.role === 'admin',
        isManager: user?.role === 'manager',
        isStaff: user?.role === 'admin' || user?.role === 'manager',
        isSignInModalOpen,
        signInReason,
        authError,
        openSignInModal,
        closeSignInModal,
        login,
        register,
        signOut,
        updateProfileDefaults,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
