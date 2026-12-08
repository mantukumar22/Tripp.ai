'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Calendar, MapPin, Ticket } from 'lucide-react';
import { useFirebaseAuth } from '@/components/FirebaseProvider';
import { TopHeader } from '@/components/TopHeader';
import {
  joinTripWithCode,
  lookupJoinCode,
  type JoinCodePreview,
} from '@/lib/trip-service';

export default function JoinByLinkPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = decodeURIComponent(params.code || '').toUpperCase();

  const { user, authReady, signInWithGoogle } = useFirebaseAuth();
  const [lookupState, setLookupState] = useState<{
    key: string;
    preview: JoinCodePreview | null;
    error: string | null;
  } | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const uid = user?.uid;
  const expectedKey = uid ? `${uid}:${code}` : null;

  useEffect(() => {
    if (!authReady || !uid) return;

    let cancelled = false;
    const currentKey = `${uid}:${code}`;

    lookupJoinCode(code)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setLookupState({
            key: currentKey,
            preview: null,
            error: 'This invite link is invalid or has expired.',
          });
        } else if (!res.active) {
          setLookupState({
            key: currentKey,
            preview: null,
            error: 'This trip has been closed and is no longer accepting joins.',
          });
        } else {
          setLookupState({
            key: currentKey,
            preview: res,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLookupState({
          key: currentKey,
          preview: null,
          error: err instanceof Error ? err.message : 'Unable to verify invite.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, code]);

  const loading = Boolean(
    authReady && expectedKey && lookupState?.key !== expectedKey
  );
  const preview =
    expectedKey && lookupState?.key === expectedKey ? lookupState.preview : null;
  const error =
    joinError ||
    (expectedKey && lookupState?.key === expectedKey ? lookupState.error : null);

  const handleJoin = async () => {
    if (!user || joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      const tripId = await joinTripWithCode(user, code);
      router.push(`/trip/${tripId}`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not join trip.');
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader backHref="/" />
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                Join code: {code}
              </p>
              <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Trip Invitation
              </h1>
            </div>
          </div>

          {!authReady || loading ? (
            <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : !user ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with Google to view this trip invitation and join the
                group.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Sign in with Google
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
              <Link
                href="/"
                className="w-full min-h-[44px] inline-flex items-center justify-center text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Back to trips
              </Link>
            </div>
          ) : preview ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100">
                  {preview.tripName}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  {preview.origin} → {preview.destination}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {preview.startDate} – {preview.endDate} · {preview.currency}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleJoin()}
                disabled={joining}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60"
              >
                {joining ? 'Joining trip...' : 'Join Trip'}
              </button>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
