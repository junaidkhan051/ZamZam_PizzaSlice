import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider, ADMIN_EMAIL, OperationType, handleFirestoreError, testConnection } from '../firebase';

export interface CustomerProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  defaultAddress?: string;
  nearbyLandmark?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: CustomerProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  isSignInModalOpen: boolean;
  signInReason: string;
  authError: string | null;
  openSignInModal: (reason?: string) => void;
  closeSignInModal: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
  updateProfileDefaults: (updates: { phone?: string; defaultAddress?: string; nearbyLandmark?: string; displayName?: string }) => Promise<void>;
  getIdToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [signInReason, setSignInReason] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection();
  }, []);

  const syncUserProfileAndRole = useCallback(async (firebaseUser: User) => {
    const emailLower = (firebaseUser.email || '').toLowerCase();
    let adminFlag = Boolean(firebaseUser.emailVerified && emailLower === ADMIN_EMAIL);

    if (!adminFlag && firebaseUser.uid) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        if (adminSnap.exists()) {
          adminFlag = true;
        }
      } catch {
        // Non-admin read denial is expected when document does not exist
      }
    }
    setIsAdmin(adminFlag);

    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as CustomerProfile;
        setProfile(data);
      } else if (firebaseUser.emailVerified && firebaseUser.email) {
        const newProfile: CustomerProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: (firebaseUser.displayName || firebaseUser.email.split('@')[0] || 'Customer').slice(0, 100),
        };
        await setDoc(userRef, {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile(newProfile);
      } else {
        setProfile({
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || 'Customer',
        });
      }
    } catch (error) {
      console.warn('Could not sync profile:', error);
      setProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: firebaseUser.displayName || 'Customer',
      });
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await syncUserProfileAndRole(firebaseUser);
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [syncUserProfileAndRole]);

  const openSignInModal = useCallback((reason?: string) => {
    setAuthError(null);
    setSignInReason(reason || '');
    setIsSignInModalOpen(true);
  }, []);

  const closeSignInModal = useCallback(() => {
    setAuthError(null);
    setIsSignInModalOpen(false);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      setIsSignInModalOpen(false);
      return result.user;
    } catch (error: unknown) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: string }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in was cancelled. Click the button again whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else {
        setAuthError('Could not complete Google sign-in. Please try again.');
      }
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const updateProfileDefaults = useCallback(
    async (updates: { phone?: string; defaultAddress?: string; nearbyLandmark?: string; displayName?: string }) => {
      if (!user) throw new Error('Sign in required to update profile.');
      const userRef = doc(db, 'users', user.uid);
      const cleanUpdates: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
        cleanUpdates.displayName = updates.displayName.trim().slice(0, 100);
      }
      if (typeof updates.phone === 'string') {
        cleanUpdates.phone = updates.phone.trim().slice(0, 30);
      }
      if (typeof updates.defaultAddress === 'string') {
        cleanUpdates.defaultAddress = updates.defaultAddress.trim().slice(0, 260);
      }
      if (typeof updates.nearbyLandmark === 'string') {
        cleanUpdates.nearbyLandmark = updates.nearbyLandmark.trim().slice(0, 160);
      }

      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const { updateDoc } = await import('firebase/firestore');
          await updateDoc(userRef, cleanUpdates);
        } else if (user.emailVerified && user.email) {
          await setDoc(userRef, {
            uid: user.uid,
            email: user.email,
            displayName: (updates.displayName || user.displayName || user.email.split('@')[0] || 'Customer').slice(0, 100),
            ...(updates.phone !== undefined ? { phone: updates.phone.trim().slice(0, 30) } : {}),
            ...(updates.defaultAddress !== undefined ? { defaultAddress: updates.defaultAddress.trim().slice(0, 260) } : {}),
            ...(updates.nearbyLandmark !== undefined ? { nearbyLandmark: updates.nearbyLandmark.trim().slice(0, 160) } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) {
      throw new Error('Please sign in with Google before continuing.');
    }
    return auth.currentUser.getIdToken();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        isSignInModalOpen,
        signInReason,
        authError,
        openSignInModal,
        closeSignInModal,
        signInWithGoogle,
        signOut,
        updateProfileDefaults,
        getIdToken,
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
