import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { CatalogData } from '../types/catalog';
import {
  checkIsAdminUser,
  ensurePublicSnapshotExists,
  fetchCatalogData,
  fetchPublicCatalogOptimized,
  publishCatalogSnapshot,
} from '../lib/catalogService';
import { auth, googleProvider, testConnection } from '../lib/firebase';

const CATALOG_CHANNEL_NAME = 'evident-classup-catalog';
const CATALOG_STORAGE_KEY = 'evident-classup-catalog-updated-at';
const FOCUS_REFRESH_COOLDOWN_MS = 5 * 60_000;

export interface RefreshCatalogOptions {
  silent?: boolean;
  broadcast?: boolean;
  bypassCache?: boolean;
}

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
  refreshCatalog: (options?: RefreshCatalogOptions) => Promise<void>;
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

function broadcastCatalogChange(): void {
  const stamp = String(Date.now());
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CATALOG_CHANNEL_NAME);
      ch.postMessage({ type: 'catalog-updated', ts: stamp });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
  try {
    window.localStorage.setItem(CATALOG_STORAGE_KEY, stamp);
  } catch {
    // Ignore storage quota/privacy errors
  }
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

  const lastFetchedAtRef = useRef<number>(0);
  const fetchSeqRef = useRef<number>(0);
  const inFlightSilentRef = useRef<boolean>(false);
  const testedAdminConnRef = useRef<boolean>(false);
  const ensuredSnapshotRef = useRef<boolean>(false);

  useEffect(() => {
    if (isAdmin && !testedAdminConnRef.current) {
      testedAdminConnRef.current = true;
      void testConnection();
    }
  }, [isAdmin]);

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
        testedAdminConnRef.current = false;
        ensuredSnapshotRef.current = false;
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshCatalog = useCallback(
    async (options?: RefreshCatalogOptions) => {
      const silent = Boolean(options?.silent);
      if (silent && inFlightSilentRef.current) return;

      const seq = ++fetchSeqRef.current;
      if (silent) {
        inFlightSilentRef.current = true;
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const data = isAdmin
          ? await fetchCatalogData(true)
          : await fetchPublicCatalogOptimized({ bypassTtl: options?.bypassCache });
        if (seq !== fetchSeqRef.current) return;
        setCatalog(data);
        setError(null);
        lastFetchedAtRef.current = Date.now();

        if (isAdmin && user) {
          if (options?.broadcast) {
            try {
              await publishCatalogSnapshot(user.uid, data);
            } catch (snapshotErr) {
              console.warn('Public snapshot sync warning:', snapshotErr);
            }
            broadcastCatalogChange();
          } else if (!ensuredSnapshotRef.current) {
            ensuredSnapshotRef.current = true;
            void ensurePublicSnapshotExists(user.uid, data);
          }
        } else if (options?.broadcast) {
          broadcastCatalogChange();
        }
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        if (!silent) {
          const message =
            err instanceof Error ? err.message : 'Unable to load the academic catalog from Firestore.';
          setError(message);
        }
      } finally {
        if (silent) {
          inFlightSilentRef.current = false;
        } else if (seq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [isAdmin, user]
  );

  useEffect(() => {
    if (!authReady) return;
    refreshCatalog();
  }, [authReady, refreshCatalog]);

  useEffect(() => {
    if (!authReady) return;

    const handleVisibilityOrFocus = () => {
      if (!isAdmin) return;
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastFetchedAtRef.current < FOCUS_REFRESH_COOLDOWN_MS) return;
      void refreshCatalog({ silent: true });
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === CATALOG_STORAGE_KEY && event.newValue) {
        void refreshCatalog({ silent: true, bypassCache: true });
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(CATALOG_CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === 'catalog-updated') {
            void refreshCatalog({ silent: true, bypassCache: true });
          }
        };
      }
    } catch {
      channel = null;
    }

    if (isAdmin) {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
      window.addEventListener('focus', handleVisibilityOrFocus);
    }
    window.addEventListener('storage', handleStorage);

    return () => {
      if (isAdmin) {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        window.removeEventListener('focus', handleVisibilityOrFocus);
      }
      window.removeEventListener('storage', handleStorage);
      if (channel) channel.close();
    };
  }, [authReady, isAdmin, refreshCatalog]);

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
