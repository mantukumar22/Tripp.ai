'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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
  MapPin,
  Receipt,
  Scale,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '@/lib/firebase';
import { useFirebaseAuth } from './FirebaseProvider';
import { TopHeader } from './TopHeader';
import { AnimatedSky } from './AnimatedSky';
import { RouteTab } from './RouteTab';
import { ExpensesTab } from './ExpensesTab';
import { BalancesTab } from './BalancesTab';
import { SummaryTab } from './SummaryTab';
import { syncUserTripIndex } from '@/lib/trip-service';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { TRAVEL_IMAGES, pickTripCoverImage } from '@/lib/travel-assets';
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

  useEffect(() => {
    if (!uid || !trip || !access) return;
    const myMember = members.find((m) => m.id === access.memberId);
    const joinedAt = myMember?.joinedAt || trip.startDate;
    void syncUserTripIndex(uid, trip, access.role, joinedAt);
  }, [uid, trip, access, members]);

  const loading = Boolean(authReady && expectedKey && loadedKey !== expectedKey);

  if (!authReady || loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
        <TopHeader backHref="/" title="Loading trip..." />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-4">
          <div className="h-32 rounded-3xl bg-[#EAE5D9] dark:bg-[#162920] animate-pulse" />
          <div className="h-64 rounded-2xl bg-[#EAE5D9] dark:bg-[#162920] animate-pulse" />
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
        <TopHeader backHref="/" title="TripSplit" />
        <main className="relative flex-1 flex items-center justify-center p-4 overflow-hidden">
          <div className="absolute inset-0">
            <Image
              src={TRAVEL_IMAGES.heroMountainOverlook}
              alt="Scenic mountain valley overlook"
              fill
              priority
              sizes="100vw"
              referrerPolicy="no-referrer"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-[#F7F5EF]/80 dark:bg-[#0B1410]/85 backdrop-blur-[2px]" />
            <AnimatedSky variant="daylight" />
          </div>

          <div className="relative z-10 max-w-md w-full bg-[#FFFFFF]/95 dark:bg-[#122019]/95 backdrop-blur-md border border-[#E4DFD3] dark:border-[#1E3429] rounded-3xl p-7 text-center space-y-4 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2E6245] dark:text-[#66B987]">
              Members Only Workspace
            </p>
            <h1 className="font-display text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA]">
              Sign in to{' '}
              <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                view this trip
              </span>
            </h1>
            <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
              Continue with Google to open the live itinerary, expenses, and
              balances.
            </p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full min-h-[48px] text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
            >
              Sign in with Google →
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (errorMsg || !trip) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F5EF] dark:bg-[#0B1410]">
        <TopHeader backHref="/" title="Trip unavailable" />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-6 text-center space-y-4 shadow-sm">
            <p className="text-sm text-[#C2412D] dark:text-[#FB7185]">
              {errorMsg || 'Trip not found.'}
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[44px] px-5 text-sm font-medium rounded-full border border-[#D4CEC0] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:bg-[#EFECE3] dark:hover:bg-[#162920] transition-colors"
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
  const coverImage = pickTripCoverImage(
    trip.name,
    trip.origin,
    trip.destination
  );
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
    <div className="min-h-screen flex flex-col pb-20 lg:pb-10 bg-[#F7F5EF] dark:bg-[#0B1410]">
      <TopHeader
        title={trip.name}
        backHref="/"
        isClosed={trip.isClosed}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onShareClick={() => setShareOpen(true)}
      />

      {/* Compact Scenic Trip Header Banner */}
      <section className="relative overflow-hidden border-b border-[#E4DFD3] dark:border-[#1E3429] bg-[#1D3A2A]">
        <Image
          src={coverImage}
          alt={`${trip.origin} to ${trip.destination} scenic view`}
          fill
          priority
          sizes="100vw"
          referrerPolicy="no-referrer"
          className="object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#13291D]/92 via-[#1D3A2A]/78 to-[#13291D]/55"
          aria-hidden="true"
        />
        <AnimatedSky variant="mist" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#CBE4D3]">
              {trip.currency} · {members.length}{' '}
              {members.length === 1 ? 'traveler' : 'travelers'} ·{' '}
              {trip.timezone}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight truncate">
              {trip.name}
            </h1>
            <p className="inline-flex items-center gap-1.5 text-sm text-[#EAF2EC]">
              <MapPin className="w-4 h-4 text-[#8CD3A7] shrink-0" />
              <span className="truncate">
                {trip.origin} → {trip.destination}
              </span>
            </p>
          </div>

          <p className="text-xs sm:text-sm font-mono-tabular text-[#D8E9DD] shrink-0">
            {trip.startDate} → {trip.endDate}
          </p>
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        {trip.isClosed ? (
          <div className="px-4 py-3 rounded-xl bg-[#EFECE3] dark:bg-[#122019] border border-[#DFD9C9] dark:border-[#1E3429] flex items-center gap-2.5 text-sm text-[#3E5245] dark:text-[#C5D5CA]">
            <Lock className="w-4 h-4 text-[#2E6245] dark:text-[#66B987] shrink-0" />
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

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Trip navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#F7F5EF]/95 dark:bg-[#0B1410]/95 backdrop-blur-md border-t border-[#E4DFD3] dark:border-[#1E3429] grid grid-cols-4 items-center"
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
                  ? 'text-[#1D3A2A] dark:text-[#66B987]'
                  : 'text-[#6A7B70] dark:text-[#8CA293]'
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
              className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#122019] rounded-t-3xl sm:rounded-3xl border border-[#E4DFD3] dark:border-[#1E3429] p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                  Invite travelers
                </h3>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {trip.isClosed ? (
                <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
                  This trip is closed and no longer accepts new members.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#F7F5EF] dark:bg-[#0B1410] border border-[#E4DFD3] dark:border-[#1E3429] space-y-1">
                    <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                      Join code
                    </p>
                    <p className="font-mono-tabular text-2xl font-bold tracking-widest text-[#18291F] dark:text-[#F4F1EA]">
                      {trip.joinCode}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                      Share link
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={shareUrl}
                        className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-xs font-mono-tabular text-[#3E5245] dark:text-[#C5D5CA]"
                      />
                      <button
                        type="button"
                        onClick={() => void copyInvite()}
                        className="min-h-[44px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] shrink-0 transition-colors"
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
