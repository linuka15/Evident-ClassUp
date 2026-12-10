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

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [catalog, setCatalog] = useState<CatalogData>(emptyCatalog);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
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

  const signInAsCurator = useCallback(async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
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
