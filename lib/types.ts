export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type MemberRole = 'admin' | 'member';

export type TransportMode =
  | 'car'
  | 'bus'
  | 'train'
  | 'flight'
  | 'bike'
  | 'walking';

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitMode = 'equal' | 'exact';

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string; // YYYY-MM-DD in trip timezone
  endDate: string; // YYYY-MM-DD in trip timezone
  timezone: string;
  currency: CurrencyCode;
  joinCode: string;
  isClosed: boolean;
  closedAt?: string | null;
  createdBy: string;
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserTripIndex {
  tripId: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  role: MemberRole;
  joinedAt: string;
  isClosed: boolean;
  updatedAt?: unknown;
}

export interface TripMember {
  id: string;
  uid?: string | null;
  displayName: string;
  email?: string | null;
  role: MemberRole;
  joinedAt: string; // YYYY-MM-DD
  leftAt?: string | null; // YYYY-MM-DD or null
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TripStop {
  id: string;
  orderKey: string;
  name: string;
  arrivalAt?: string | null; // YYYY-MM-DDTHH:mm or empty
  departureAt?: string | null;
  durationMinutes?: number | null;
  notes?: string | null;
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TripLeg {
  id: string; // `${fromStopId}__${toStopId}`
  fromStopId: string;
  toStopId: string;
  mode: TransportMode;
  version: number;
  updatedAt?: unknown;
}

export interface TripExpense {
  id: string;
  title: string;
  amountMinor: number; // integer minor units (e.g., paise/cents)
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD in trip timezone
  isFixedCost: boolean;
  isPreTrip: boolean;
  payerMemberId: string;
  splitMode: SplitMode;
  participantIds: string[];
  sharesMinor: Record<string, number>;
  manuallyIncludedIds: string[];
  createdByUid: string;
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}
