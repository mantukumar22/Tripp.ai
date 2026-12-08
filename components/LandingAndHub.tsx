'use client';

import React, { useEffect, useState } from 'react';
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
  Plus,
  Route as RouteIcon,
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
      <div className="min-h-screen flex flex-col">
        <TopHeader />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-12">
          <div className="animate-pulse space-y-6">
            <div className="h-10 w-64 bg-slate-200 dark:bg-slate-800 rounded-xl" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
              <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
              <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopHeader />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
                Collaborative route planning &amp; exact rupee settlement
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-[1.12]">
                Plan every stop together. Settle every paise fairly.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                TripSplit tracks your multi-stop route, transport legs, late
                joiners, and shared expenses in real time—with zero rounding
                drift and minimum-transfer settlements.
              </p>

              {authError ? (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
                  {authError}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="min-h-[48px] px-6 inline-flex items-center gap-2.5 text-sm sm:text-base font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                >
                  Continue with Google
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <RouteIcon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                    Concurrent Route &amp; Leg Modes
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Insert stops anywhere without losing unchanged leg modes or
                    overwriting teammates.
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                    Integer Minor-Unit Ledger
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Auto-filters late joiners and early leavers by calendar
                    date, with exact-sum validation and zero floating-point math.
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                    Optimal Trip Settlement
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Bitmask zero-sum partitioning minimizes transfers when you
                    close the trip and lock it read-only.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Hero / Action Header */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-1.5">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Signed in as {user.displayName || user.email}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Your Group Trips
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleLoadDemo()}
              disabled={demoLoading}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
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
              className="min-h-[44px] px-4 inline-flex items-center gap-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Ticket className="w-4 h-4" />
              Join with code
            </button>

            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowCreate(true);
              }}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New trip
            </button>
          </div>
        </section>

        {actionError ? (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
            {actionError}
          </div>
        ) : null}

        {loadError ? (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
            {loadError}
          </div>
        ) : null}

        {/* Trips Grid */}
        {loadingTrips ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse p-5"
              />
            ))}
          </div>
        ) : trips.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                No trips yet
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                Start a new group itinerary, join one using a teammate&apos;s
                invite code, or load our 6-day Rajasthan demo trip to explore
                routes and settlements right away.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void handleLoadDemo()}
                disabled={demoLoading}
                className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-60"
              >
                <Compass className="w-4 h-4" />
                {demoLoading ? 'Creating Rajasthan demo...' : 'Load demo trip (Rajasthan)'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create trip
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {trips.map((t) => (
              <button
                key={t.tripId}
                type="button"
                onClick={() => router.push(`/trip/${t.tripId}`)}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 rounded-2xl p-5 transition-colors flex flex-col justify-between gap-4 min-h-[156px]"
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display font-semibold text-lg text-slate-900 dark:text-slate-100 line-clamp-1">
                      {t.name}
                    </h2>
                    {t.isClosed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        <Lock className="w-3.5 h-3.5" />
                        Closed
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 truncate">
                    {t.origin} → {t.destination}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 w-full text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                    <Calendar className="w-3.5 h-3.5" />
                    {t.startDate} – {t.endDate}
                  </span>
                  <span className="inline-flex items-center gap-1.5 capitalize">
                    <Users className="w-3.5 h-3.5" />
                    {t.role} · {t.currency}
                  </span>
                </div>
              </button>
            ))}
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
              className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-6 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Create a new trip
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateTrip} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Trip name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. Spiti Valley Roadtrip"
                    value={tripName}
                    onChange={(e) => setTripName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Origin
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Delhi"
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Destination
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Kaza"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Start date
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      End date
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Base currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol}) — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Trip timezone
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                    className="min-h-[44px] px-4 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60"
                  >
                    {creating ? 'Creating...' : 'Create trip'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Join via Code Modal */}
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
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Join a trip
                </h2>
                <button
                  type="button"
                  onClick={() => setShowJoin(false)}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleLookupCode} className="space-y-3">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Enter 6-character join code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={32}
                    placeholder="e.g. RJ2026"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-tabular uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={lookupBusy}
                    className="min-h-[44px] px-4 text-sm font-medium rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                  >
                    {lookupBusy ? 'Checking...' : 'Find trip'}
                  </button>
                </div>
              </form>

              {joinPreview ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                      {joinPreview.tripName}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {joinPreview.origin} → {joinPreview.destination}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-1">
                      {joinPreview.startDate} – {joinPreview.endDate} · {joinPreview.currency}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConfirmJoin()}
                    disabled={joining}
                    className="w-full min-h-[44px] text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-60"
                  >
                    {joining ? 'Joining...' : 'Join trip as Member'}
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
