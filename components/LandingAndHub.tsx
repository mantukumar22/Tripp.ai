'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  ArrowRight,
  Calendar,
  Compass,
  Lock,
  MapPin,
  Plus,
  Route as RouteIcon,
  Scale,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '@/lib/firebase';
import { useFirebaseAuth } from './FirebaseProvider';
import { TopHeader } from './TopHeader';
import { AnimatedSky } from './AnimatedSky';
import {
  createTrip,
  joinTripWithCode,
  loadDemoTrip,
  lookupJoinCode,
  type JoinCodePreview,
} from '@/lib/trip-service';
import { CURRENCIES, getCalendarDateInTimeZone } from '@/lib/money';
import type { CurrencyCode, UserTripIndex } from '@/lib/types';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import {
  DESTINATIONS_GALLERY,
  TRAVEL_IMAGES,
  pickTripCoverImage,
} from '@/lib/travel-assets';

export function LandingAndHub() {
  const router = useRouter();
  const { user, authReady, authError, signInWithGoogle } = useFirebaseAuth();

  const [tripSnapshot, setTripSnapshot] = useState<{
    uid: string;
    items: UserTripIndex[];
    error: string | null;
  } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create Trip Form
  const todayStr = getCalendarDateInTimeZone(new Date(), 'Asia/Kolkata');
  const [tripName, setTripName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [creating, setCreating] = useState(false);

  // Join Code Form
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinPreview, setJoinPreview] = useState<JoinCodePreview | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [joining, setJoining] = useState(false);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;

    const path = `users/${uid}/trips`;
    const q = query(
      collection(db, 'users', uid, 'trips'),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          ...(d.data() as UserTripIndex),
          tripId: d.id,
        }));
        setTripSnapshot({ uid, items, error: null });
      },
      (err) => {
        setTripSnapshot({
          uid,
          items: [],
          error: 'Unable to load your trips.',
        });
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const trips = uid && tripSnapshot?.uid === uid ? tripSnapshot.items : [];
  const loadError = uid && tripSnapshot?.uid === uid ? tripSnapshot.error : null;
  const loadingTrips = Boolean(authReady && uid && tripSnapshot?.uid !== uid);

  const handleLoadDemo = async () => {
    if (!user || demoLoading) return;
    setActionError(null);
    setDemoLoading(true);
    try {
      const tripId = await loadDemoTrip(user);
      router.push(`/trip/${tripId}`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not create demo trip.'
      );
      setDemoLoading(false);
    }
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || creating) return;
    if (!tripName.trim() || !origin.trim() || !destination.trim()) {
      setActionError('Please enter trip name, origin, and destination.');
      return;
    }
    if (endDate < startDate) {
      setActionError('End date cannot be earlier than start date.');
      return;
    }

    setActionError(null);
    setCreating(true);
    try {
      const tripId = await createTrip(user, {
        name: tripName,
        origin,
        destination,
        startDate,
        endDate,
        timezone,
        currency,
      });
      setShowCreate(false);
      router.push(`/trip/${tripId}`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to create trip.'
      );
      setCreating(false);
    }
  };

  const handleLookupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim() || lookupBusy) return;
    setActionError(null);
    setJoinPreview(null);
    setLookupBusy(true);
    try {
      const preview = await lookupJoinCode(joinCodeInput);
      if (!preview) {
        setActionError('No trip found for that join code.');
      } else if (!preview.active) {
        setActionError('This trip is closed and no longer accepts new members.');
      } else {
        setJoinPreview(preview);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not check join code.'
      );
    } finally {
      setLookupBusy(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!user || !joinPreview || joining) return;
    setActionError(null);
    setJoining(true);
    try {
      const tripId = await joinTripWithCode(user, joinPreview.code);
      setShowJoin(false);
      router.push(`/trip/${tripId}`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to join trip.'
      );
      setJoining(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
        <TopHeader />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-12">
          <div className="animate-pulse space-y-6">
            <div className="h-12 w-72 bg-[#EAE5D9] dark:bg-[#162920] rounded-2xl" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="h-56 bg-[#EAE5D9] dark:bg-[#162920] rounded-3xl" />
              <div className="h-56 bg-[#EAE5D9] dark:bg-[#162920] rounded-3xl" />
              <div className="h-56 bg-[#EAE5D9] dark:bg-[#162920] rounded-3xl" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ────────────────────────────────────────────────────────────────────────────
   * UNAUTHENTICATED LOGIN & EDITORIAL LANDING VIEW (TerraGo-Inspired 4K + Sky)
   * ──────────────────────────────────────────────────────────────────────────── */
  if (!user) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
        <TopHeader showLandingNav />

        {/* Full-bleed 4K Hero + Login Gate with Animated Clouds & Flying Birds */}
        <section className="relative overflow-hidden min-h-[600px] lg:min-h-[680px] flex items-center">
          <Image
            src={TRAVEL_IMAGES.heroMountainOverlook}
            alt="Travelers overlooking green mountain peaks and sunlit lake valley"
            fill
            priority
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="object-cover object-center"
          />

          {/* Soft atmospheric scrim matching editorial cream-to-transparent fade */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#F7F5EF] via-[#F7F5EF]/88 to-[#F7F5EF]/15 dark:from-[#0B1410] dark:via-[#0B1410]/85 dark:to-[#0B1410]/25"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#F7F5EF] to-transparent dark:from-[#0B1410]"
            aria-hidden="true"
          />

          {/* Animated Sky: Drifting Clouds & Flying Bird Flocks */}
          <AnimatedSky variant="daylight" />

          <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-6">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2E6245] dark:text-[#66B987]">
                  EXPLORE · PLAN TOGETHER · SETTLE FAIRLY
                </p>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#18291F] dark:text-[#F4F1EA] leading-[1.08]">
                  Meaningful{' '}
                  <span className="block">
                    Journeys{' '}
                    <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                      settled cleanly
                    </span>
                  </span>
                  <span className="block">
                    for{' '}
                    <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                      Every Mile
                    </span>
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-[#47594D] dark:text-[#C5D5CA] max-w-xl leading-relaxed">
                  Build multi-stop itineraries, track transport legs across the
                  group, and split every rupee with integer-exact math and
                  minimum-transfer settlements.
                </p>

                {authError ? (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185] max-w-md">
                    {authError}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="min-h-[50px] px-7 inline-flex items-center gap-2.5 text-sm sm:text-base font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] shadow-md transition-colors"
                  >
                    Continue with Google
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#destinations"
                    className="min-h-[50px] px-6 inline-flex items-center gap-2 text-sm font-medium rounded-full bg-[#FFFFFF]/85 dark:bg-[#122019]/85 backdrop-blur-sm border border-[#D4CEC0] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:bg-[#FFFFFF] dark:hover:bg-[#162920] transition-colors"
                  >
                    Explore Destinations
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs font-medium text-[#3E5245] dark:text-[#B5C6BA]">
                  <span className="inline-flex items-center gap-1.5">
                    <RouteIcon className="w-4 h-4 text-[#2E6245] dark:text-[#66B987]" />
                    Preserved Route Legs
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#2E6245] dark:text-[#66B987]" />
                    Zero-Float Paise Math
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#2E6245] dark:text-[#66B987]" />
                    Real-Time Sync &amp; Locks
                  </span>
                </div>
              </div>

              {/* Floating Editorial Login Card on Right */}
              <div className="lg:col-span-5 flex lg:justify-end">
                <div className="w-full max-w-md bg-[#FFFFFF]/90 dark:bg-[#122019]/92 backdrop-blur-md border border-[#E4DFD3] dark:border-[#1E3429] rounded-3xl p-6 sm:p-7 shadow-xl space-y-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2E6245] dark:text-[#66B987]">
                      Member Access
                    </p>
                    <Compass className="w-5 h-5 text-[#2E6245] dark:text-[#66B987]" />
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="font-display text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA]">
                      Sign in to{' '}
                      <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                        TripSplit
                      </span>
                    </h2>
                    <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
                      Create a new expedition, join friends with an invite code,
                      or load the 6-day Rajasthan demo trip in one click.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="w-full min-h-[48px] px-5 inline-flex items-center justify-center gap-2.5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
                  >
                    Sign in with Google
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="pt-3 border-t border-[#E4DFD3] dark:border-[#1E3429] grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="font-mono-tabular text-base font-bold text-[#18291F] dark:text-[#F4F1EA]">
                        100%
                      </p>
                      <p className="text-[11px] text-[#5B6B60] dark:text-[#9BB0A2]">
                        Exact integer
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-base font-bold text-[#18291F] dark:text-[#F4F1EA]">
                        &le;15
                      </p>
                      <p className="text-[11px] text-[#5B6B60] dark:text-[#9BB0A2]">
                        Bitmask DP
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-base font-bold text-[#18291F] dark:text-[#F4F1EA]">
                        Live
                      </p>
                      <p className="text-[11px] text-[#5B6B60] dark:text-[#9BB0A2]">
                        Firestore sync
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Top Group Destinations (4-col 4K Photo Cards) */}
        <section
          id="destinations"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18291F] dark:text-[#F4F1EA]">
                Featured Trip{' '}
                <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                  Destinations
                </span>
              </h2>
              <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
                Breathtaking routes. Zero spreadsheet headaches.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="min-h-[44px] px-5 inline-flex items-center gap-1.5 text-sm font-medium rounded-full border border-[#D4CEC0] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:bg-[#EFECE3] dark:hover:bg-[#162920] transition-colors whitespace-nowrap"
            >
              Load Rajasthan Demo
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {DESTINATIONS_GALLERY.map((dest) => (
              <div
                key={dest.id}
                className="group bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="relative h-44 w-full overflow-hidden">
                  <Image
                    src={dest.image}
                    alt={`${dest.title}, ${dest.region}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    referrerPolicy="no-referrer"
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA] truncate">
                      {dest.title}
                    </p>
                    <p className="text-xs text-[#2E6245] dark:text-[#66B987] font-medium">
                      {dest.region}
                    </p>
                    <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] mt-1 truncate">
                      {dest.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    aria-label={`Plan trip to ${dest.title}`}
                    className="w-9 h-9 rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] flex items-center justify-center shrink-0 transition-colors"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Core TripSplit Capabilities (3-col Editorial Cards) */}
        <section
          id="features"
          className="bg-[#EFECE3]/70 dark:bg-[#0F1B15] border-y border-[#E4DFD3] dark:border-[#1E3429] py-14 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18291F] dark:text-[#F4F1EA]">
                Built for{' '}
                <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                  Real Group Travel
                </span>
              </h2>
              <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
                Every edge case handled automatically — from late joiners to
                optimistic conflict checks.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl overflow-hidden flex flex-col">
                <div className="relative h-44 w-full">
                  <Image
                    src={TRAVEL_IMAGES.destJaipurAmber}
                    alt="Scenic heritage route stop in Jaipur"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                </div>
                <div className="p-5 space-y-2 flex-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2E6245] dark:text-[#66B987]">
                    <RouteIcon className="w-4 h-4" />
                    Multi-stop itinerary
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#18291F] dark:text-[#F4F1EA]">
                    Route &amp; Transport Legs
                  </h3>
                  <p className="text-sm text-[#47594D] dark:text-[#B5C6BA] leading-relaxed">
                    Insert stops anywhere using fractional order keys. Unchanged
                    legs preserve their car, train, or flight modes.
                  </p>
                </div>
              </div>

              <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl overflow-hidden flex flex-col">
                <div className="relative h-44 w-full">
                  <Image
                    src={TRAVEL_IMAGES.destRajasthanUdaipur}
                    alt="Evening lakefront palace in Udaipur"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                </div>
                <div className="p-5 space-y-2 flex-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2E6245] dark:text-[#66B987]">
                    <Wallet className="w-4 h-4" />
                    Strict integer paise math
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#18291F] dark:text-[#F4F1EA]">
                    Late Joiners &amp; Fixed Costs
                  </h3>
                  <p className="text-sm text-[#47594D] dark:text-[#B5C6BA] leading-relaxed">
                    Calendar-aware defaults auto-exclude members before they
                    join or after they leave. Saved expenses never drift.
                  </p>
                </div>
              </div>

              <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl overflow-hidden flex flex-col">
                <div className="relative h-44 w-full">
                  <Image
                    src={TRAVEL_IMAGES.destHimalayaTrail}
                    alt="Alpine mountain trail and lake"
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                </div>
                <div className="p-5 space-y-2 flex-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2E6245] dark:text-[#66B987]">
                    <Scale className="w-4 h-4" />
                    Bitmask DP settlement
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#18291F] dark:text-[#F4F1EA]">
                    Minimum-Transfer Settlement
                  </h3>
                  <p className="text-sm text-[#47594D] dark:text-[#B5C6BA] leading-relaxed">
                    Cancels circular debts into maximum zero-sum subgroups so
                    the group pays back in the fewest transfers possible.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Forest-Mist Quantitative Banner (with Animated Mist Clouds & Birds) */}
        <section
          id="impact"
          className="relative overflow-hidden py-16 sm:py-20 bg-[#1D3A2A] text-white"
        >
          <Image
            src={TRAVEL_IMAGES.forestMistBanner}
            alt="Misty pine forest mountain ridge"
            fill
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="object-cover opacity-55"
          />
          <div
            className="absolute inset-0 bg-[#13291D]/72"
            aria-hidden="true"
          />
          <AnimatedSky variant="mist" />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 text-center space-y-10">
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Precision That{' '}
                <span className="font-serif-italic font-normal text-[#9FE0B8]">
                  Makes a Difference
                </span>
              </h2>
              <p className="text-sm text-[#D6E6DC]">
                Transparent math, conflict-safe transactions, and clear final
                reports.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div className="space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full border border-white/35 flex items-center justify-center">
                  <Wallet className="w-5 h-5 text-[#9FE0B8]" />
                </div>
                <p className="font-mono-tabular text-2xl sm:text-3xl font-bold">
                  0 Paise
                </p>
                <p className="text-xs text-[#CFE1D6]">
                  Floating-point rounding drift
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full border border-white/35 flex items-center justify-center">
                  <Scale className="w-5 h-5 text-[#9FE0B8]" />
                </div>
                <p className="font-mono-tabular text-2xl sm:text-3xl font-bold">
                  DP + Greedy
                </p>
                <p className="text-xs text-[#CFE1D6]">
                  Minimum payment transfers
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full border border-white/35 flex items-center justify-center">
                  <Users className="w-5 h-5 text-[#9FE0B8]" />
                </div>
                <p className="font-mono-tabular text-2xl sm:text-3xl font-bold">
                  4 Currencies
                </p>
                <p className="text-xs text-[#CFE1D6]">
                  INR, USD, EUR &amp; GBP support
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full border border-white/35 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-[#9FE0B8]" />
                </div>
                <p className="font-mono-tabular text-2xl sm:text-3xl font-bold">
                  Versioned
                </p>
                <p className="text-xs text-[#CFE1D6]">
                  Optimistic Firestore locking
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Bottom CTA Banner with 4K View & Animated Sky */}
        <section
          id="get-started"
          className="relative overflow-hidden py-16 sm:py-20"
        >
          <Image
            src={TRAVEL_IMAGES.destPushkarDunes}
            alt="Scenic golden ridges overlooking desert valley"
            fill
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#F7F5EF] via-[#F7F5EF]/90 to-[#F7F5EF]/30 dark:from-[#0B1410] dark:via-[#0B1410]/88 dark:to-[#0B1410]/30"
            aria-hidden="true"
          />
          <AnimatedSky variant="daylight" />

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-lg space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2E6245] dark:text-[#66B987]">
                READY FOR YOUR NEXT ROUTE
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#18291F] dark:text-[#F4F1EA]">
                Ready to Travel{' '}
                <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                  Together?
                </span>
              </h2>
              <p className="text-sm sm:text-base text-[#47594D] dark:text-[#C5D5CA]">
                Sign in with Google to spin up your group workspace or try the
                6-day Rajasthan demo itinerary right away.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="min-h-[48px] px-7 inline-flex items-center gap-2 text-sm sm:text-base font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] shadow-md transition-colors"
                >
                  Sign in &amp; Plan Your Trip
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  /* ────────────────────────────────────────────────────────────────────────────
   * AUTHENTICATED TRIPS HUB (Harmonized Forest & Warm Linen + Scenic Banner)
   * ──────────────────────────────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
      <TopHeader />

      {/* Scenic Compact Welcome Banner with Clouds & Birds */}
      <section className="relative overflow-hidden border-b border-[#E4DFD3] dark:border-[#1E3429] bg-[#1D3A2A]">
        <Image
          src={TRAVEL_IMAGES.forestMistBanner}
          alt="Misty pine valley vista"
          fill
          priority
          sizes="100vw"
          referrerPolicy="no-referrer"
          className="object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#13291D]/90 via-[#1D3A2A]/75 to-[#13291D]/55"
          aria-hidden="true"
        />
        <AnimatedSky variant="mist" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A8DFC0]">
              Traveler Workspace · {user.displayName || user.email}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Your{' '}
              <span className="font-serif-italic font-normal text-[#A8DFC0]">
                Journeys
              </span>
            </h1>
            <p className="text-sm text-[#DAE8DF] max-w-xl">
              Manage multi-stop routes, invite travelers with a share code, or
              explore the 6-day Rajasthan demo trip.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={demoLoading}
              onClick={() => void handleLoadDemo()}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 text-sm font-medium rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#A8DFC0]" />
              {demoLoading ? 'Creating Rajasthan demo...' : 'Load demo trip'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setJoinPreview(null);
                setJoinCodeInput('');
                setShowJoin(true);
              }}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 text-sm font-medium rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white transition-colors whitespace-nowrap"
            >
              <Ticket className="w-4 h-4" />
              Join via code
            </button>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowCreate(true);
              }}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#F7F5EF] hover:bg-white text-[#18291F] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New trip
            </button>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {actionError ? (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185] flex items-center justify-between gap-3">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {loadError ? (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185]">
            {loadError}
          </div>
        ) : null}

        {loadingTrips ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="h-56 bg-[#EAE5D9] dark:bg-[#162920] rounded-2xl animate-pulse" />
            <div className="h-56 bg-[#EAE5D9] dark:bg-[#162920] rounded-2xl animate-pulse" />
          </div>
        ) : trips.length === 0 ? (
          <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-3xl p-8 sm:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F1EB] dark:bg-[#1A3326] text-[#1D3A2A] dark:text-[#66B987] flex items-center justify-center mx-auto">
              <Compass className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="font-display text-lg font-semibold text-[#18291F] dark:text-[#F4F1EA]">
                No trips yet
              </h2>
              <p className="text-sm text-[#5B6B60] dark:text-[#9BB0A2]">
                Start a fresh group trip, enter a friend&apos;s join code, or
                try the 6-day Rajasthan demo trip with Aman, Riya, Karan, and
                Neha.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={demoLoading}
                onClick={() => void handleLoadDemo()}
                className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                {demoLoading ? 'Loading demo...' : 'Load demo trip'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-medium rounded-full border border-[#D4CEC0] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:bg-[#EFECE3] dark:hover:bg-[#162920] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create trip
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {trips.map((t) => {
              const cover = pickTripCoverImage(
                t.name,
                t.origin,
                t.destination
              );
              return (
                <button
                  key={t.tripId}
                  type="button"
                  onClick={() => router.push(`/trip/${t.tripId}`)}
                  className="text-left group bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] hover:border-[#2E6245] dark:hover:border-[#66B987] rounded-2xl overflow-hidden transition-all shadow-xs hover:shadow-md flex flex-col"
                >
                  <div className="relative h-36 w-full overflow-hidden">
                    <Image
                      src={cover}
                      alt={t.name}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      referrerPolicy="no-referrer"
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#13291D]/70 via-transparent to-transparent"
                      aria-hidden="true"
                    />
                    <span className="absolute bottom-2.5 left-3.5 text-xs font-medium text-white/95 inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#9FE0B8]" />
                      {t.origin} → {t.destination}
                    </span>
                  </div>

                  <div className="p-5 space-y-2.5 flex-1 flex flex-col justify-between w-full">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display font-bold text-lg text-[#18291F] dark:text-[#F4F1EA] group-hover:text-[#1D3A2A] dark:group-hover:text-[#66B987] transition-colors truncate">
                        {t.name}
                      </h3>
                      {t.isClosed ? (
                        <Lock className="w-4 h-4 text-[#5B6B60] dark:text-[#9BB0A2] shrink-0 mt-1" />
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#EFECE3] dark:border-[#1E3429] text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                        <Calendar className="w-3.5 h-3.5" />
                        {t.startDate} – {t.endDate}
                      </span>
                      <span className="font-medium capitalize text-[#2E6245] dark:text-[#66B987]">
                        {t.role} · {t.currency}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Create Trip Modal */}
      <AnimatePresence>
        {showCreate ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="w-full sm:max-w-lg bg-[#FFFFFF] dark:bg-[#122019] rounded-t-3xl sm:rounded-3xl border border-[#E4DFD3] dark:border-[#1E3429] p-6 max-h-[90vh] overflow-y-auto shadow-xl"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                  Create a new trip
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateTrip} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                    Trip name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. Spiti Valley Road Trip"
                    value={tripName}
                    onChange={(e) => setTripName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Origin
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Delhi"
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Destination
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Kaza"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Start date
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (endDate < e.target.value) {
                          setEndDate(e.target.value);
                        }
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      End date
                    </label>
                    <input
                      type="date"
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Base currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Trip timezone
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    >
                      <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                      <option value="UTC">UTC</option>
                      <option value="Europe/London">Europe/London</option>
                      <option value="Europe/Berlin">Europe/Berlin</option>
                      <option value="America/New_York">America/New_York</option>
                      <option value="America/Los_Angeles">America/Los_Angeles</option>
                      <option value="Asia/Singapore">Asia/Singapore</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="min-h-[44px] px-4 text-sm font-medium rounded-full text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
                  >
                    {creating ? 'Creating...' : 'Create trip'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Join Code Modal */}
      <AnimatePresence>
        {showJoin ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#122019] rounded-t-3xl sm:rounded-3xl border border-[#E4DFD3] dark:border-[#1E3429] p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                  Join a trip
                </h2>
                <button
                  type="button"
                  onClick={() => setShowJoin(false)}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleLookupCode} className="space-y-3">
                <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA]">
                  Enter invite join code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={12}
                    placeholder="e.g. RAJ482"
                    value={joinCodeInput}
                    onChange={(e) =>
                      setJoinCodeInput(e.target.value.toUpperCase())
                    }
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                  />
                  <button
                    type="submit"
                    disabled={lookupBusy}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
                  >
                    {lookupBusy ? 'Checking...' : 'Find'}
                  </button>
                </div>
              </form>

              {joinPreview ? (
                <div className="p-4 rounded-2xl bg-[#F7F5EF] dark:bg-[#0B1410] border border-[#E4DFD3] dark:border-[#1E3429] space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-[#18291F] dark:text-[#F4F1EA]">
                      {joinPreview.tripName}
                    </h3>
                    <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] mt-0.5">
                      {joinPreview.origin} → {joinPreview.destination} ·{' '}
                      {joinPreview.startDate} – {joinPreview.endDate}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={joining}
                    onClick={() => void handleConfirmJoin()}
                    className="w-full min-h-[44px] text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
                  >
                    {joining ? 'Joining...' : 'Join this trip'}
                  </button>
                </div>
              ) : null}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
