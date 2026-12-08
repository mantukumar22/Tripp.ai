'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '@/lib/firebase';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({
  user: null,
  authReady: false,
  authError: null,
  signInWithGoogle: async () => {},
  logOut: async () => {},
});

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(() => !isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(() =>
    !isFirebaseConfigured
      ? 'Firebase configuration is missing. Set NEXT_PUBLIC_FIREBASE_* environment variables.'
      : null
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      },
      (err) => {
        setAuthError(err.message);
        setAuthReady(true);
      }
    );
    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    if (!isFirebaseConfigured || !auth) {
      const msg =
        'Firebase configuration is missing. Set NEXT_PUBLIC_FIREBASE_* environment variables.';
      setAuthError(msg);
      throw new Error(msg);
    }

    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
      throw err;
    }
  };

  const logOut = async () => {
    if (!auth) return;
    setAuthError(null);
    await signOut(auth);
  };

  return (
    <FirebaseAuthContext.Provider
      value={{ user, authReady, authError, signInWithGoogle, logOut }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth() {
  return useContext(FirebaseAuthContext);
}
