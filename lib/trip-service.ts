'use client';

import {
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';
import {
  BusinessRuleError,
  OperationType,
  VersionConflictError,
  handleFirestoreError,
} from './firestore-errors';
import {
  computeEqualSplit,
  evaluateParticipantInclusions,
  getCalendarDateInTimeZone,
  getEffectiveExpenseDate,
  memberHasExpenses,
  validateExactSplit,
} from './money';
import { buildLegId, generateOrderKeyBetween } from './route-logic';
import type {
  CurrencyCode,
  ExpenseCategory,
  MemberRole,
  SplitMode,
  TransportMode,
  Trip,
  TripExpense,
  TripLeg,
  TripMember,
  TripStop,
} from './types';

function makeRandomId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${randomPart}`;
}

export function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export interface CreateTripInput {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  timezone: string;
  currency: CurrencyCode;
}

export async function createTrip(
  user: User,
  input: CreateTripInput
): Promise<string> {
  const tripId = makeRandomId('trip');
  const joinCode = generateJoinCode();
  const displayName =
    user.displayName?.trim() || user.email?.split('@')[0] || 'Organizer';

  const batch = writeBatch(db);

  const tripRef = doc(db, 'trips', tripId);
  const accessRef = doc(db, 'trips', tripId, 'access', user.uid);
  const memberRef = doc(db, 'trips', tripId, 'members', user.uid);
  const userTripRef = doc(db, 'users', user.uid, 'trips', tripId);
  const joinCodeRef = doc(db, 'joinCodes', joinCode);

  const originStopId = makeRandomId('stop');
  const destStopId = makeRandomId('stop');
  const originStopRef = doc(db, 'trips', tripId, 'stops', originStopId);
  const destStopRef = doc(db, 'trips', tripId, 'stops', destStopId);

  batch.set(tripRef, {
    name: input.name.trim().slice(0, 120),
    origin: input.origin.trim().slice(0, 120),
    destination: input.destination.trim().slice(0, 120),
    startDate: input.startDate,
    endDate: input.endDate,
    timezone: input.timezone,
    currency: input.currency,
    joinCode,
    isClosed: false,
    closedAt: null,
    createdBy: user.uid,
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(accessRef, {
    uid: user.uid,
    memberId: user.uid,
    role: 'admin',
    joinedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid: user.uid,
    displayName: displayName.slice(0, 80),
    email: (user.email ?? '').slice(0, 160),
    role: 'admin',
    joinedAt: input.startDate,
    leftAt: null,
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(userTripRef, {
    tripId,
    name: input.name.trim().slice(0, 120),
    origin: input.origin.trim().slice(0, 120),
    destination: input.destination.trim().slice(0, 120),
    startDate: input.startDate,
    endDate: input.endDate,
    currency: input.currency,
    role: 'admin',
    joinedAt: input.startDate,
    isClosed: false,
    updatedAt: serverTimestamp(),
  });

  batch.set(joinCodeRef, {
    code: joinCode,
    tripId,
    tripName: input.name.trim().slice(0, 120),
    origin: input.origin.trim().slice(0, 120),
    destination: input.destination.trim().slice(0, 120),
    startDate: input.startDate,
    endDate: input.endDate,
    currency: input.currency,
    active: true,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(originStopRef, {
    orderKey: 'M',
    name: input.origin.trim().slice(0, 120),
    arrivalAt: null,
    departureAt: `${input.startDate}T08:00`,
    durationMinutes: 0,
    notes: 'Trip origin',
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(destStopRef, {
    orderKey: 'Z',
    name: input.destination.trim().slice(0, 120),
    arrivalAt: `${input.endDate}T18:00`,
    departureAt: null,
    durationMinutes: 0,
    notes: 'Final destination',
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return tripId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `trips/${tripId}`);
  }
}

/**
 * Creates a private copy of the 6-day Rajasthan demo trip for the signed-in user:
 * Delhi > Jaipur > Ajmer > Pushkar > Udaipur
 * Members: Aman (Admin), Riya, Karan, and Neha joining Day 4.
 */
export async function loadDemoTrip(user: User): Promise<string> {
  const tripId = makeRandomId('demo');
  const joinCode = generateJoinCode();

  const startDate = '2026-11-10';
  const endDate = '2026-11-15';
  const day4Date = '2026-11-13';

  const batch = writeBatch(db);

  batch.set(doc(db, 'trips', tripId), {
    name: 'Rajasthan Heritage Loop',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate,
    endDate,
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    joinCode,
    isClosed: false,
    closedAt: null,
    createdBy: user.uid,
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'trips', tripId, 'access', user.uid), {
    uid: user.uid,
    memberId: 'aman',
    role: 'admin',
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', user.uid, 'trips', tripId), {
    tripId,
    name: 'Rajasthan Heritage Loop',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate,
    endDate,
    currency: 'INR',
    role: 'admin',
    joinedAt: startDate,
    isClosed: false,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'joinCodes', joinCode), {
    code: joinCode,
    tripId,
    tripName: 'Rajasthan Heritage Loop',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate,
    endDate,
    currency: 'INR',
    active: true,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });

  // Members: Aman, Riya, Karan from Day 1; Neha joins Day 4
  const demoMembers: Array<{
    id: string;
    uid: string | null;
    displayName: string;
    email: string | null;
    role: MemberRole;
    joinedAt: string;
  }> = [
    {
      id: 'aman',
      uid: user.uid,
      displayName: 'Aman',
      email: user.email ?? null,
      role: 'admin',
      joinedAt: startDate,
    },
    {
      id: 'riya',
      uid: null,
      displayName: 'Riya',
      email: null,
      role: 'member',
      joinedAt: startDate,
    },
    {
      id: 'karan',
      uid: null,
      displayName: 'Karan',
      email: null,
      role: 'member',
      joinedAt: startDate,
    },
    {
      id: 'neha',
      uid: null,
      displayName: 'Neha',
      email: null,
      role: 'member',
      joinedAt: day4Date,
    },
  ];

  for (const m of demoMembers) {
    batch.set(doc(db, 'trips', tripId, 'members', m.id), {
      uid: m.uid,
      displayName: m.displayName,
      email: m.email,
      role: m.role,
      joinedAt: m.joinedAt,
      leftAt: null,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Route: Delhi > Jaipur > Ajmer > Pushkar > Udaipur
  const demoStops = [
    {
      id: 'stop_delhi',
      orderKey: 'B0',
      name: 'Delhi',
      arrivalAt: null,
      departureAt: '2026-11-10T06:10',
      durationMinutes: 0,
      notes: 'Meet at New Delhi Railway Station (Platform 1).',
    },
    {
      id: 'stop_jaipur',
      orderKey: 'E0',
      name: 'Jaipur',
      arrivalAt: '2026-11-10T10:45',
      departureAt: '2026-11-12T08:30',
      durationMinutes: 2745,
      notes: 'Hawa Mahal, Amber Fort & Johari Bazaar.',
    },
    {
      id: 'stop_ajmer',
      orderKey: 'H0',
      name: 'Ajmer',
      arrivalAt: '2026-11-12T10:45',
      departureAt: '2026-11-12T14:30',
      durationMinutes: 225,
      notes: 'Dargah Sharif & Ana Sagar Lake lunch stop.',
    },
    {
      id: 'stop_pushkar',
      orderKey: 'K0',
      name: 'Pushkar',
      arrivalAt: '2026-11-12T15:10',
      departureAt: '2026-11-13T11:00',
      durationMinutes: 1190,
      notes: 'Desert sunset camp; Neha joins on Day 4 morning.',
    },
    {
      id: 'stop_udaipur',
      orderKey: 'N0',
      name: 'Udaipur',
      arrivalAt: '2026-11-13T17:30',
      departureAt: '2026-11-15T20:00',
      durationMinutes: 3030,
      notes: 'Lake Pichola boat ride, City Palace & departure.',
    },
  ];

  for (const s of demoStops) {
    batch.set(doc(db, 'trips', tripId, 'stops', s.id), {
      orderKey: s.orderKey,
      name: s.name,
      arrivalAt: s.arrivalAt,
      departureAt: s.departureAt,
      durationMinutes: s.durationMinutes,
      notes: s.notes,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const demoLegs: Array<{ from: string; to: string; mode: TransportMode }> = [
    { from: 'stop_delhi', to: 'stop_jaipur', mode: 'train' },
    { from: 'stop_jaipur', to: 'stop_ajmer', mode: 'car' },
    { from: 'stop_ajmer', to: 'stop_pushkar', mode: 'car' },
    { from: 'stop_pushkar', to: 'stop_udaipur', mode: 'bus' },
  ];

  for (const l of demoLegs) {
    const legId = buildLegId(l.from, l.to);
    batch.set(doc(db, 'trips', tripId, 'legs', legId), {
      fromStopId: l.from,
      toStopId: l.to,
      mode: l.mode,
      version: 1,
      updatedAt: serverTimestamp(),
    });
  }

  // Expenses in paise: showcases pre-trip fixed cost, Day 1-3 (3 members), Day 4+ (4 members)
  const demoExpenses: Array<{
    id: string;
    title: string;
    amountMinor: number;
    category: ExpenseCategory;
    date: string;
    isFixedCost: boolean;
    isPreTrip: boolean;
    payerMemberId: string;
    participantIds: string[];
  }> = [
    {
      id: 'exp_1',
      title: 'Intercity Cab & Tempo Booking (Pre-trip)',
      amountMinor: 9000_00,
      category: 'transport',
      date: startDate,
      isFixedCost: true,
      isPreTrip: true,
      payerMemberId: 'aman',
      participantIds: ['aman', 'karan', 'riya'],
    },
    {
      id: 'exp_2',
      title: 'Jaipur Haveli Stay (2 Nights)',
      amountMinor: 7200_00,
      category: 'stay',
      date: '2026-11-10',
      isFixedCost: false,
      isPreTrip: false,
      payerMemberId: 'aman',
      participantIds: ['aman', 'karan', 'riya'],
    },
    {
      id: 'exp_3',
      title: 'Chokhi Dhani Dinner & Folk Evening',
      amountMinor: 2400_00,
      category: 'food',
      date: '2026-11-11',
      isFixedCost: false,
      isPreTrip: false,
      payerMemberId: 'riya',
      participantIds: ['aman', 'karan', 'riya'],
    },
    {
      id: 'exp_4',
      title: 'Pushkar Desert Camp',
      amountMinor: 4500_00,
      category: 'stay',
      date: '2026-11-12',
      isFixedCost: false,
      isPreTrip: false,
      payerMemberId: 'karan',
      participantIds: ['aman', 'karan', 'riya'],
    },
    {
      id: 'exp_5',
      title: 'Lake Pichola Sunset Boat & Dinner (Day 4)',
      amountMinor: 1200_00,
      category: 'activities',
      date: day4Date,
      isFixedCost: false,
      isPreTrip: false,
      payerMemberId: 'karan',
      participantIds: ['aman', 'karan', 'neha', 'riya'],
    },
    {
      id: 'exp_6',
      title: 'Udaipur City Palace & Local Crafts',
      amountMinor: 2000_00,
      category: 'shopping',
      date: '2026-11-14',
      isFixedCost: false,
      isPreTrip: false,
      payerMemberId: 'neha',
      participantIds: ['aman', 'karan', 'neha', 'riya'],
    },
  ];

  for (const e of demoExpenses) {
    batch.set(doc(db, 'trips', tripId, 'expenses', e.id), {
      title: e.title,
      amountMinor: e.amountMinor,
      category: e.category,
      date: e.date,
      isFixedCost: e.isFixedCost,
      isPreTrip: e.isPreTrip,
      payerMemberId: e.payerMemberId,
      splitMode: 'equal',
      participantIds: e.participantIds,
      sharesMinor: computeEqualSplit(e.amountMinor, e.participantIds),
      manuallyIncludedIds: [],
      createdByUid: user.uid,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return tripId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `trips/${tripId}`);
  }
}

export interface JoinCodePreview {
  code: string;
  tripId: string;
  tripName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  active: boolean;
}

export async function lookupJoinCode(
  rawCode: string
): Promise<JoinCodePreview | null> {
  const code = rawCode.trim().toUpperCase();
  if (!code || !/^[a-zA-Z0-9_\-]+$/.test(code)) return null;
  const path = `joinCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'joinCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data() as JoinCodePreview;
    return { ...data, code };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function joinTripWithCode(
  user: User,
  rawCode: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase();
  const preview = await lookupJoinCode(code);
  if (!preview || !preview.active) {
    throw new BusinessRuleError('Invalid or inactive join code.');
  }

  const tripId = preview.tripId;
  const existingAccess = await getDoc(
    doc(db, 'trips', tripId, 'access', user.uid)
  );
  if (existingAccess.exists()) {
    // Already a member — ensure user trip index exists and return tripId
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', user.uid, 'trips', tripId),
      {
        tripId,
        name: preview.tripName,
        origin: preview.origin,
        destination: preview.destination,
        startDate: preview.startDate,
        endDate: preview.endDate,
        currency: preview.currency,
        role: existingAccess.data().role ?? 'member',
        joinedAt: preview.startDate,
        isClosed: false,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
    return tripId;
  }

  const today = getCalendarDateInTimeZone(new Date(), 'Asia/Kolkata');
  const joinedAt = today < preview.startDate ? preview.startDate : today;
  const displayName =
    user.displayName?.trim() || user.email?.split('@')[0] || 'Traveler';

  const batch = writeBatch(db);
  batch.set(doc(db, 'trips', tripId, 'access', user.uid), {
    uid: user.uid,
    memberId: user.uid,
    role: 'member',
    joinCode: code,
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'trips', tripId, 'members', user.uid), {
    uid: user.uid,
    displayName: displayName.slice(0, 80),
    email: (user.email ?? '').slice(0, 160),
    role: 'member',
    joinedAt,
    leftAt: null,
    version: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', user.uid, 'trips', tripId), {
    tripId,
    name: preview.tripName,
    origin: preview.origin,
    destination: preview.destination,
    startDate: preview.startDate,
    endDate: preview.endDate,
    currency: preview.currency,
    role: 'member',
    joinedAt,
    isClosed: false,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return tripId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `trips/${tripId}/access/${user.uid}`);
  }
}

export async function syncUserTripIndex(
  uid: string,
  trip: Trip,
  role: MemberRole,
  joinedAt: string
): Promise<void> {
  const ref = doc(db, 'users', uid, 'trips', trip.id);
  try {
    const batch = writeBatch(db);
    batch.set(ref, {
      tripId: trip.id,
      name: trip.name,
      origin: trip.origin,
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      currency: trip.currency,
      role,
      joinedAt,
      isClosed: trip.isClosed,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-critical index sync failure should not disrupt viewing
  }
}

export async function updateTripSettings(
  tripId: string,
  expectedVersion: number,
  patch: {
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    timezone: string;
    currency: CurrencyCode;
  }
): Promise<void> {
  const tripRef = doc(db, 'trips', tripId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tripRef);
      if (!snap.exists()) throw new BusinessRuleError('Trip not found.');
      const current = snap.data() as Trip;
      if (current.isClosed) {
        throw new BusinessRuleError('Trip is closed and read-only.');
      }
      if (current.version !== expectedVersion) {
        throw new VersionConflictError();
      }
      tx.update(tripRef, {
        name: patch.name.trim().slice(0, 120),
        origin: patch.origin.trim().slice(0, 120),
        destination: patch.destination.trim().slice(0, 120),
        startDate: patch.startDate,
        endDate: patch.endDate,
        timezone: patch.timezone,
        currency: patch.currency,
        version: current.version + 1,
        updatedAt: serverTimestamp(),
      });
      if (current.joinCode) {
        tx.update(doc(db, 'joinCodes', current.joinCode), {
          tripName: patch.name.trim().slice(0, 120),
          origin: patch.origin.trim().slice(0, 120),
          destination: patch.destination.trim().slice(0, 120),
          startDate: patch.startDate,
          endDate: patch.endDate,
          currency: patch.currency,
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `trips/${tripId}`);
  }
}

export async function closeTrip(
  tripId: string,
  expectedVersion: number,
  uid: string
): Promise<void> {
  const tripRef = doc(db, 'trips', tripId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tripRef);
      if (!snap.exists()) throw new BusinessRuleError('Trip not found.');
      const current = snap.data() as Trip;
      if (current.isClosed) return;
      if (current.version !== expectedVersion) {
        throw new VersionConflictError();
      }

      const closedAt = new Date().toISOString();
      if (current.joinCode) {
        tx.update(doc(db, 'joinCodes', current.joinCode), {
          active: false,
        });
      }
      tx.update(tripRef, {
        isClosed: true,
        closedAt,
        version: current.version + 1,
        updatedAt: serverTimestamp(),
      });
      const userTripRef = doc(db, 'users', uid, 'trips', tripId);
      const userTripSnap = await tx.get(userTripRef);
      if (userTripSnap.exists()) {
        tx.update(userTripRef, {
          isClosed: true,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `trips/${tripId}`);
  }
}

// Members
export async function addTripMember(
  tripId: string,
  input: { displayName: string; email?: string; role: MemberRole; joinedAt: string }
): Promise<string> {
  const memberId = makeRandomId('m');
  const memberRef = doc(db, 'trips', tripId, 'members', memberId);
  const tripRef = doc(db, 'trips', tripId);
  try {
    await runTransaction(db, async (tx) => {
      const tripSnap = await tx.get(tripRef);
      if (!tripSnap.exists()) throw new BusinessRuleError('Trip not found.');
      if (tripSnap.data().isClosed) {
        throw new BusinessRuleError('Closed trips cannot add members.');
      }
      tx.set(memberRef, {
        uid: null,
        displayName: input.displayName.trim().slice(0, 80),
        email: input.email ? input.email.trim().slice(0, 160) : null,
        role: input.role,
        joinedAt: input.joinedAt,
        leftAt: null,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    return memberId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `trips/${tripId}/members/${memberId}`);
  }
}

export async function updateTripMember(
  tripId: string,
  memberId: string,
  expectedVersion: number,
  patch: {
    displayName: string;
    role: MemberRole;
    joinedAt: string;
    leftAt: string | null;
  }
): Promise<void> {
  const memberRef = doc(db, 'trips', tripId, 'members', memberId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(memberRef);
      if (!snap.exists()) throw new BusinessRuleError('Member not found.');
      const current = snap.data() as TripMember;
      if (current.version !== expectedVersion) {
        throw new VersionConflictError();
      }
      if (patch.leftAt && patch.leftAt < patch.joinedAt) {
        throw new BusinessRuleError('Leave date cannot be earlier than join date.');
      }
      tx.update(memberRef, {
        displayName: patch.displayName.trim().slice(0, 80),
        role: patch.role,
        joinedAt: patch.joinedAt,
        leftAt: patch.leftAt || null,
        version: current.version + 1,
        updatedAt: serverTimestamp(),
      });
      if (current.uid) {
        const accessRef = doc(db, 'trips', tripId, 'access', current.uid);
        const accessSnap = await tx.get(accessRef);
        if (accessSnap.exists()) {
          tx.update(accessRef, { role: patch.role });
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `trips/${tripId}/members/${memberId}`);
  }
}

export async function deleteTripMember(
  tripId: string,
  member: TripMember,
  expenses: TripExpense[]
): Promise<void> {
  if (memberHasExpenses(member.id, expenses)) {
    throw new BusinessRuleError(
      `${member.displayName} is linked to existing expenses and cannot be deleted. Set a leave date instead.`
    );
  }
  const memberRef = doc(db, 'trips', tripId, 'members', member.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(memberRef);
      if (!snap.exists()) return;
      if (snap.data().version !== member.version) {
        throw new VersionConflictError();
      }
      tx.delete(memberRef);
      if (member.uid) {
        tx.delete(doc(db, 'trips', tripId, 'access', member.uid));
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `trips/${tripId}/members/${member.id}`);
  }
}

// Route Stops & Legs
export async function addRouteStop(
  tripId: string,
  input: {
    prevOrderKey: string | null;
    nextOrderKey: string | null;
    name: string;
    arrivalAt?: string | null;
    departureAt?: string | null;
    durationMinutes?: number | null;
    notes?: string | null;
  }
): Promise<string> {
  const stopId = makeRandomId('stop');
  const orderKey = generateOrderKeyBetween(
    input.prevOrderKey,
    input.nextOrderKey
  );
  const stopRef = doc(db, 'trips', tripId, 'stops', stopId);
  try {
    await runTransaction(db, async (tx) => {
      const tripSnap = await tx.get(doc(db, 'trips', tripId));
      if (!tripSnap.exists() || tripSnap.data().isClosed) {
        throw new BusinessRuleError('Cannot modify a closed trip.');
      }
      tx.set(stopRef, {
        orderKey,
        name: input.name.trim().slice(0, 120),
        arrivalAt: input.arrivalAt || null,
        departureAt: input.departureAt || null,
        durationMinutes:
          typeof input.durationMinutes === 'number' && input.durationMinutes >= 0
            ? Math.trunc(input.durationMinutes)
            : null,
        notes: input.notes ? input.notes.trim().slice(0, 1000) : null,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    return stopId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `trips/${tripId}/stops/${stopId}`);
  }
}

export async function updateRouteStop(
  tripId: string,
  stopId: string,
  expectedVersion: number,
  patch: {
    name: string;
    arrivalAt?: string | null;
    departureAt?: string | null;
    durationMinutes?: number | null;
    notes?: string | null;
    orderKey?: string;
  }
): Promise<void> {
  const stopRef = doc(db, 'trips', tripId, 'stops', stopId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(stopRef);
      if (!snap.exists()) throw new BusinessRuleError('Stop not found.');
      const current = snap.data() as TripStop;
      if (current.version !== expectedVersion) {
        throw new VersionConflictError();
      }
      tx.update(stopRef, {
        orderKey: patch.orderKey ?? current.orderKey,
        name: patch.name.trim().slice(0, 120),
        arrivalAt: patch.arrivalAt || null,
        departureAt: patch.departureAt || null,
        durationMinutes:
          typeof patch.durationMinutes === 'number' && patch.durationMinutes >= 0
            ? Math.trunc(patch.durationMinutes)
            : null,
        notes: patch.notes ? patch.notes.trim().slice(0, 1000) : null,
        version: current.version + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `trips/${tripId}/stops/${stopId}`);
  }
}

export async function reorderRouteStop(
  tripId: string,
  stop: TripStop,
  prevOrderKey: string | null,
  nextOrderKey: string | null
): Promise<void> {
  const newOrderKey = generateOrderKeyBetween(prevOrderKey, nextOrderKey);
  const stopRef = doc(db, 'trips', tripId, 'stops', stop.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(stopRef);
      if (!snap.exists()) throw new BusinessRuleError('Stop not found.');
      const current = snap.data() as TripStop;
      if (current.version !== stop.version) {
        throw new VersionConflictError();
      }
      tx.update(stopRef, {
        orderKey: newOrderKey,
        version: current.version + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `trips/${tripId}/stops/${stop.id}`);
  }
}

export async function deleteRouteStop(
  tripId: string,
  stop: TripStop
): Promise<void> {
  const stopRef = doc(db, 'trips', tripId, 'stops', stop.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(stopRef);
      if (!snap.exists()) return;
      if (snap.data().version !== stop.version) {
        throw new VersionConflictError();
      }
      tx.delete(stopRef);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `trips/${tripId}/stops/${stop.id}`);
  }
}

export async function upsertLegMode(
  tripId: string,
  fromStopId: string,
  toStopId: string,
  mode: TransportMode,
  existingLeg: TripLeg | null
): Promise<void> {
  const legId = buildLegId(fromStopId, toStopId);
  const legRef = doc(db, 'trips', tripId, 'legs', legId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(legRef);
      if (!snap.exists()) {
        if (existingLeg) {
          throw new VersionConflictError();
        }
        tx.set(legRef, {
          fromStopId,
          toStopId,
          mode,
          version: 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        const current = snap.data() as TripLeg;
        if (existingLeg && current.version !== existingLeg.version) {
          throw new VersionConflictError();
        }
        tx.update(legRef, {
          mode,
          version: current.version + 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `trips/${tripId}/legs/${legId}`);
  }
}

// Expenses
export interface SaveExpenseInput {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  date: string;
  isFixedCost: boolean;
  isPreTrip: boolean;
  payerMemberId: string;
  splitMode: SplitMode;
  participantIds: string[];
  sharesMinor: Record<string, number>;
}

export async function saveTripExpense(
  trip: Trip,
  members: TripMember[],
  isAdmin: boolean,
  uid: string,
  input: SaveExpenseInput,
  existingExpense: TripExpense | null
): Promise<string> {
  if (trip.isClosed) {
    throw new BusinessRuleError('Trip is closed and read-only.');
  }
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new BusinessRuleError('Amount must be greater than zero.');
  }

  const effectiveDate = getEffectiveExpenseDate(
    input.date,
    input.isPreTrip,
    trip.startDate
  );

  const inclusion = evaluateParticipantInclusions(
    members,
    input.participantIds,
    effectiveDate,
    isAdmin
  );
  if (!inclusion.valid) {
    throw new BusinessRuleError(
      'Only an Admin can manually include members outside their join/leave dates.'
    );
  }

  const uniqueParticipants = [...new Set(input.participantIds)].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );

  const finalShares =
    input.splitMode === 'equal'
      ? computeEqualSplit(input.amountMinor, uniqueParticipants)
      : input.sharesMinor;

  const exactValidation = validateExactSplit(
    input.amountMinor,
    finalShares,
    uniqueParticipants
  );
  if (!exactValidation.valid) {
    throw new BusinessRuleError(
      exactValidation.error || 'Split shares do not sum to total amount.'
    );
  }

  const expenseId = existingExpense ? existingExpense.id : makeRandomId('exp');
  const expenseRef = doc(db, 'trips', trip.id, 'expenses', expenseId);

  try {
    await runTransaction(db, async (tx) => {
      const tripSnap = await tx.get(doc(db, 'trips', trip.id));
      if (!tripSnap.exists() || tripSnap.data().isClosed) {
        throw new BusinessRuleError('Trip is closed and read-only.');
      }

      if (!existingExpense) {
        tx.set(expenseRef, {
          title: input.title.trim().slice(0, 160),
          amountMinor: input.amountMinor,
          category: input.category,
          date: input.date,
          isFixedCost: input.isFixedCost,
          isPreTrip: input.isPreTrip,
          payerMemberId: input.payerMemberId,
          splitMode: input.splitMode,
          participantIds: uniqueParticipants,
          sharesMinor: finalShares,
          manuallyIncludedIds: inclusion.manuallyIncludedIds,
          createdByUid: uid,
          version: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const snap = await tx.get(expenseRef);
        if (!snap.exists()) {
          throw new BusinessRuleError('Expense was deleted by another traveler.');
        }
        const current = snap.data() as TripExpense;
        if (current.version !== existingExpense.version) {
          throw new VersionConflictError();
        }
        tx.update(expenseRef, {
          title: input.title.trim().slice(0, 160),
          amountMinor: input.amountMinor,
          category: input.category,
          date: input.date,
          isFixedCost: input.isFixedCost,
          isPreTrip: input.isPreTrip,
          payerMemberId: input.payerMemberId,
          splitMode: input.splitMode,
          participantIds: uniqueParticipants,
          sharesMinor: finalShares,
          manuallyIncludedIds: inclusion.manuallyIncludedIds,
          version: current.version + 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
    return expenseId;
  } catch (err) {
    handleFirestoreError(
      err,
      existingExpense ? OperationType.UPDATE : OperationType.CREATE,
      `trips/${trip.id}/expenses/${expenseId}`
    );
  }
}

export async function deleteTripExpense(
  tripId: string,
  expense: TripExpense
): Promise<void> {
  const expenseRef = doc(db, 'trips', tripId, 'expenses', expense.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(expenseRef);
      if (!snap.exists()) return;
      if (snap.data().version !== expense.version) {
        throw new VersionConflictError();
      }
      tx.delete(expenseRef);
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `trips/${tripId}/expenses/${expense.id}`
    );
  }
}

export function getTripCollectionRefs(tripId: string) {
  return {
    tripDoc: doc(db, 'trips', tripId),
    membersCol: collection(db, 'trips', tripId, 'members'),
    stopsCol: collection(db, 'trips', tripId, 'stops'),
    legsCol: collection(db, 'trips', tripId, 'legs'),
    expensesCol: collection(db, 'trips', tripId, 'expenses'),
    accessCol: collection(db, 'trips', tripId, 'access'),
  };
}
