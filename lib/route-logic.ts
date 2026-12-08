import type { TripLeg, TripStop } from './types';

// Lexicographically ordered base-62 alphabet ('0'-'9' < 'A'-'Z' < 'a'-'z')
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = ALPHABET.length;

function charToIndex(ch: string): number {
  const idx = ALPHABET.indexOf(ch);
  return idx === -1 ? 0 : idx;
}

function randomTieBreaker(len = 2): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    // Avoid '0' at the tail so we can always insert before it cleanly
    const idx = 1 + Math.floor(Math.random() * (BASE - 2));
    out += ALPHABET[idx];
  }
  return out;
}

/**
 * Computes a lexicographically sortable order key strictly between `prevKey` and `nextKey`.
 * Appends a short random tiebreaker so simultaneous inserts by different collaborators
 * between the same two stops produce distinct keys and preserve both stops.
 */
export function generateOrderKeyBetween(
  prevKey: string | null,
  nextKey: string | null,
  withJitter = true
): string {
  const a = prevKey ?? '';
  const b = nextKey ?? '';

  if (prevKey !== null && nextKey !== null && prevKey >= nextKey) {
    throw new Error(`Invalid order key bounds: "${prevKey}" >= "${nextKey}"`);
  }

  let prefix = '';
  let i = 0;

  while (true) {
    const aIdx = i < a.length ? charToIndex(a[i]) : 0;
    const bIdx = nextKey === null ? BASE : i < b.length ? charToIndex(b[i]) : BASE;

    if (bIdx - aIdx > 1) {
      const mid = Math.floor((aIdx + bIdx) / 2);
      prefix += ALPHABET[mid];
      break;
    }

    // Either aIdx === bIdx or bIdx - aIdx === 1: copy a[i] (or '0') and descend
    prefix += i < a.length ? a[i] : ALPHABET[0];
    i += 1;
    if (i > 64) {
      prefix += ALPHABET[Math.floor(BASE / 2)];
      break;
    }
  }

  const candidate = withJitter ? `${prefix}${randomTieBreaker(2)}` : prefix;
  if (
    (prevKey === null || candidate > prevKey) &&
    (nextKey === null || candidate < nextKey)
  ) {
    return candidate;
  }
  return prefix;
}

export function sortStopsByOrderKey<T extends Pick<TripStop, 'id' | 'orderKey'>>(
  stops: T[]
): T[] {
  return [...stops].sort((a, b) => {
    if (a.orderKey !== b.orderKey) {
      return a.orderKey < b.orderKey ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function buildLegId(fromStopId: string, toStopId: string): string {
  return `${fromStopId}__${toStopId}`;
}

export interface LegPairStatus {
  legId: string;
  fromStop: TripStop;
  toStop: TripStop;
  leg: TripLeg | null;
}

/**
 * Given ordered stops and saved legs, preserves modes of unchanged consecutive pairs
 * and flags any newly formed consecutive pairs that lack a leg mode.
 */
export function reconcileRouteLegs(
  orderedStops: TripStop[],
  legs: TripLeg[]
): {
  pairs: LegPairStatus[];
  missingModePairs: LegPairStatus[];
} {
  const legMap = new Map<string, TripLeg>();
  for (const leg of legs) {
    legMap.set(buildLegId(leg.fromStopId, leg.toStopId), leg);
  }

  const pairs: LegPairStatus[] = [];
  const missingModePairs: LegPairStatus[] = [];

  for (let i = 0; i < orderedStops.length - 1; i++) {
    const fromStop = orderedStops[i];
    const toStop = orderedStops[i + 1];
    const legId = buildLegId(fromStop.id, toStop.id);
    const leg = legMap.get(legId) ?? null;
    const entry: LegPairStatus = { legId, fromStop, toStop, leg };
    pairs.push(entry);
    if (!leg) {
      missingModePairs.push(entry);
    }
  }

  return { pairs, missingModePairs };
}
