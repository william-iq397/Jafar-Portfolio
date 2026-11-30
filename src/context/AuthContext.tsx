import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { ADMIN_ALLOWLIST_EMAILS, auth, googleProvider, isFirebaseConfigured } from '../firebase';
import { checkAdminDocExists } from '../services/firestoreService';

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  isConfigured: boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  sendVerification: () => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function resolveAdminStatus(firebaseUser: User | null): Promise<boolean> {
  if (!firebaseUser) return false;
  const normalizedEmail = (firebaseUser.email || '').toLowerCase();
  const inEmailAllowlist =
    firebaseUser.emailVerified &&
    ADMIN_ALLOWLIST_EMAILS.some((allowed) => allowed.toLowerCase() === normalizedEmail);
  if (inEmailAllowlist) return true;
  return checkAdminDocExists(firebaseUser.uid);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      setUser(firebaseUser);
      const admin = await resolveAdminStatus(firebaseUser);
      setIsAdmin(admin);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithEmail = async (email: string, password: string) => {
    if (!auth) {
      throw new Error('Firebase Authentication is not configured.');
    }
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    setUser(credential.user);
    const admin = await resolveAdminStatus(credential.user);
    setIsAdmin(admin);
  };

  const loginWithGoogle = async () => {
    if (!auth) {
      throw new Error('Firebase Authentication is not configured.');
    }
    const credential = await signInWithPopup(auth, googleProvider);
    setUser(credential.user);
    const admin = await resolveAdminStatus(credential.user);
    setIsAdmin(admin);
  };

  const sendVerification = async () => {
    if (!auth?.currentUser) {
      throw new Error('No authenticated user session found.');
    }
    await sendEmailVerification(auth.currentUser);
  };

  const refreshSession = async () => {
    if (!auth?.currentUser) return;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    const admin = await resolveAdminStatus(auth.currentUser);
    setIsAdmin(admin);
  };

  const logout = async () => {
    if (!auth) return;
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        loading,
        isConfigured: isFirebaseConfigured,
        loginWithEmail,
        loginWithGoogle,
        sendVerification,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
