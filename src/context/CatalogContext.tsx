import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { CatalogData } from '../types/catalog';
import { checkIsAdminUser, fetchCatalogData } from '../lib/catalogService';
import { auth, googleProvider, testConnection } from '../lib/firebase';

interface CatalogContextValue {
  catalog: CatalogData;
  loading: boolean;
  error: string | null;
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  refreshCatalog: () => Promise<void>;
  signInAsCurator: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const emptyCatalog: CatalogData = {
  streams: [],
  subjects: [],
  universities: [],
  courses: [],
};

const CatalogContext = createContext<CatalogContextValue | null>(null);

function formatAuthError(err: unknown): string | null {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in was cancelled because the popup was closed. Click Curator Sign In to try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for Firebase sign-in. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google sign-in. Check your connection and try again.';
  }
  return err instanceof Error ? err.message : 'Unable to complete sign-in. Please try again.';
}

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [catalog, setCatalog] = useState<CatalogData>(emptyCatalog);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setAuthError(null);
        const adminStatus = await checkIsAdminUser(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified
        );
        setIsAdmin(adminStatus);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCatalogData(isAdmin);
      setCatalog(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load the academic catalog from Firestore.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    refreshCatalog();
  }, [authReady, refreshCatalog]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInAsCurator = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  }, []);

  return (
    <CatalogContext.Provider
      value={{
        catalog,
        loading,
        error,
        authReady,
        user,
        isAdmin,
        signingIn,
        authError,
        clearAuthError,
        refreshCatalog,
        signInAsCurator,
        signOutUser,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error('useCatalog must be used inside CatalogProvider.');
  }
  return ctx;
}
