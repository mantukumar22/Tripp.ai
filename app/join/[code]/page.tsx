'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Calendar, MapPin, Ticket } from 'lucide-react';
import { useFirebaseAuth } from '@/components/FirebaseProvider';
import { TopHeader } from '@/components/TopHeader';
import { AnimatedSky } from '@/components/AnimatedSky';
import {
  joinTripWithCode,
  lookupJoinCode,
  type JoinCodePreview,
} from '@/lib/trip-service';
import { TRAVEL_IMAGES } from '@/lib/travel-assets';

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
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
      <TopHeader backHref="/" />
      <main className="relative flex-1 flex items-center justify-center p-4 overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src={TRAVEL_IMAGES.heroMountainOverlook}
            alt="Mountain overlook scenic vista"
            fill
            priority
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-[#F7F5EF]/80 dark:bg-[#0B1410]/84 backdrop-blur-[2px]" />
          <AnimatedSky variant="daylight" />
        </div>

        <div className="relative z-10 max-w-md w-full bg-[#FFFFFF]/95 dark:bg-[#122019]/95 backdrop-blur-md border border-[#E4DFD3] dark:border-[#1E3429] rounded-3xl p-6 sm:p-7 space-y-5 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F1EB] dark:bg-[#1A3326] text-[#1D3A2A] dark:text-[#66B987] flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                Join code: {code}
              </p>
              <h1 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                Trip{' '}
                <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                  Invitation
                </span>
              </h1>
            </div>
          </div>

          {!authReady || loading ? (
            <div className="h-24 rounded-2xl bg-[#EAE5D9] dark:bg-[#162920] animate-pulse" />
          ) : !user ? (
            <div className="space-y-4">
              <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
                Sign in with Google to view this trip invitation and join the
                group.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
              >
                Sign in with Google
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <p className="text-sm text-[#C2412D] dark:text-[#FB7185]">
                {error}
              </p>
              <Link
                href="/"
                className="w-full min-h-[44px] inline-flex items-center justify-center text-sm font-medium rounded-full border border-[#D4CEC0] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:bg-[#EFECE3] dark:hover:bg-[#162920] transition-colors"
              >
                Back to trips
              </Link>
            </div>
          ) : preview ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F7F5EF] dark:bg-[#0B1410] border border-[#E4DFD3] dark:border-[#1E3429] space-y-2">
                <h2 className="font-display font-bold text-lg text-[#18291F] dark:text-[#F4F1EA]">
                  {preview.tripName}
                </h2>
                <p className="text-sm text-[#47594D] dark:text-[#B5C6BA] inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#2E6245] dark:text-[#66B987]" />
                  {preview.origin} → {preview.destination}
                </p>
                <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {preview.startDate} – {preview.endDate} · {preview.currency}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleJoin()}
                disabled={joining}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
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
