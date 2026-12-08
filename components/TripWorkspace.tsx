'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  BarChart3,
  Check,
  Copy,
  Lock,
  Map as MapIcon,
  Receipt,
  Scale,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '@/lib/firebase';
import { useFirebaseAuth } from './FirebaseProvider';
import { TopHeader } from './TopHeader';
import { RouteTab } from './RouteTab';
import { ExpensesTab } from './ExpensesTab';
import { BalancesTab } from './BalancesTab';
import { SummaryTab } from './SummaryTab';
import { syncUserTripIndex } from '@/lib/trip-service';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import type {
  MemberRole,
  Trip,
  TripExpense,
  TripLeg,
  TripMember,
  TripStop,
} from '@/lib/types';

type ActiveTab = 'route' | 'expenses' | 'balances' | 'summary';

export function TripWorkspace({ tripId }: { tripId: string }) {
  const { user, authReady, signInWithGoogle } = useFirebaseAuth();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [access, setAccess] = useState<{
    role: MemberRole;
    memberId: string;
  } | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [stops, setStops] = useState<TripStop[]>([]);
  const [legs, setLegs] = useState<TripLeg[]>([]);
  const [expenses, setExpenses] = useState<TripExpense[]>([]);

  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('route');
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const uid = user?.uid;
  const expectedKey = uid ? `${uid}:${tripId}` : null;

  useEffect(() => {
    if (!authReady || !uid) return;

    const currentKey = `${uid}:${tripId}`;

    const unsubTrip = onSnapshot(
      doc(db, 'trips', tripId),
      (snap) => {
        if (!snap.exists()) {
          setErrorMsg('Trip not found or you do not have access.');
          setTrip(null);
        } else {
          setErrorMsg(null);
          setTrip({ ...(snap.data() as Omit<Trip, 'id'>), id: snap.id });
        }
        setLoadedKey(currentKey);
      },
      (err) => {
        setLoadedKey(currentKey);
        setErrorMsg('Unable to load this trip. Ensure you are a member.');
        handleFirestoreError(err, OperationType.GET, `trips/${tripId}`);
      }
    );

    const unsubAccess = onSnapshot(
      doc(db, 'trips', tripId, 'access', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setAccess({
            role: (data.role as MemberRole) || 'member',
            memberId: String(data.memberId || uid),
          });
        }
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.GET,
          `trips/${tripId}/access/${uid}`
        );
      }
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'trips', tripId, 'members'), limit(50)),
      (snap) => {
        setMembers(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<TripMember, 'id'>),
            id: d.id,
          }))
        );
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `trips/${tripId}/members`
        );
      }
    );

    const unsubStops = onSnapshot(
      query(collection(db, 'trips', tripId, 'stops'), limit(100)),
      (snap) => {
        setStops(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<TripStop, 'id'>),
            id: d.id,
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `trips/${tripId}/stops`);
      }
    );

    const unsubLegs = onSnapshot(
      query(collection(db, 'trips', tripId, 'legs'), limit(100)),
      (snap) => {
        setLegs(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<TripLeg, 'id'>),
            id: d.id,
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `trips/${tripId}/legs`);
      }
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, 'trips', tripId, 'expenses'), limit(300)),
      (snap) => {
        setExpenses(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<TripExpense, 'id'>),
            id: d.id,
          }))
        );
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `trips/${tripId}/expenses`
        );
      }
    );

    return () => {
      unsubTrip();
      unsubAccess();
      unsubMembers();
      unsubStops();
      unsubLegs();
      unsubExpenses();
    };
  }, [authReady, uid, tripId]);

  // Keep user's personal trip index synced with trip metadata updates
  useEffect(() => {
    if (!uid || !trip || !access) return;
    const myMember = members.find((m) => m.id === access.memberId);
    const joinedAt = myMember?.joinedAt || trip.startDate;
    void syncUserTripIndex(uid, trip, access.role, joinedAt);
  }, [uid, trip, access, members]);

  const loading = Boolean(authReady && expectedKey && loadedKey !== expectedKey);

  if (!authReady || loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopHeader backHref="/" title="Loading trip..." />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-4">
          <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopHeader backHref="/" title="TripSplit" />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
            <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Sign in to view this trip
            </h1>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full min-h-[44px] text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              Sign in with Google
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (errorMsg || !trip) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopHeader backHref="/" title="Trip unavailable" />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm text-rose-600 dark:text-rose-400">
              {errorMsg || 'Trip not found.'}
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-5 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              Back to your trips
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const isAdmin = access?.role === 'admin';
  const currentMemberId = access?.memberId ?? null;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/join/${trip.joinCode}`
      : `/join/${trip.joinCode}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'route', label: 'Route', Icon: MapIcon },
    { id: 'expenses', label: 'Expenses', Icon: Receipt },
    { id: 'balances', label: 'Balances', Icon: Scale },
    { id: 'summary', label: 'Summary', Icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 lg:pb-8">
      <TopHeader
        title={trip.name}
        backHref="/"
        isClosed={trip.isClosed}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onShareClick={() => setShareOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        {trip.isClosed ? (
          <div className="px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              This trip is closed and read-only. You can still browse the
              route, expenses, and final settlement plan.
            </span>
          </div>
        ) : null}

        {activeTab === 'route' ? (
          <RouteTab trip={trip} stops={stops} legs={legs} />
        ) : null}
        {activeTab === 'expenses' ? (
          <ExpensesTab
            trip={trip}
            members={members}
            expenses={expenses}
            currentMemberId={currentMemberId}
            currentUid={uid!}
            isAdmin={isAdmin}
          />
        ) : null}
        {activeTab === 'balances' ? (
          <BalancesTab
            trip={trip}
            members={members}
            expenses={expenses}
            currentUid={uid!}
            isAdmin={isAdmin}
          />
        ) : null}
        {activeTab === 'summary' ? (
          <SummaryTab
            trip={trip}
            members={members}
            expenses={expenses}
            currentUid={uid!}
            isAdmin={isAdmin}
          />
        ) : null}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (under 15% mobile sticky cap) */}
      <nav
        aria-label="Trip navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#090D16]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Invite / Share Modal */}
      <AnimatePresence>
        {shareOpen ? (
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
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Invite travelers
                </h3>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {trip.isClosed ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  This trip is closed and no longer accepts new members.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Join code
                    </p>
                    <p className="font-mono-tabular text-2xl font-bold tracking-widest text-slate-900 dark:text-slate-100">
                      {trip.joinCode}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Share link
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={shareUrl}
                        className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-tabular text-slate-700 dark:text-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => void copyInvite()}
                        className="min-h-[44px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
                      >
                        {copied ? (
                          <>
                            <Check className="w-4 h-4" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
