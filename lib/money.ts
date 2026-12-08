import type { CurrencyCode, ExpenseCategory, TripExpense, TripMember } from './types';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
};

/**
 * Parses a decimal string like "1234.56" into integer minor units (e.g. 123456 paise)
 * using purely string and integer arithmetic — zero floating point operations.
 */
export function parseMajorToMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const wholeInt = Number.parseInt(wholePart, 10);
  const paddedFrac = fracPart.padEnd(2, '0');
  const fracInt = Number.parseInt(paddedFrac, 10);
  if (!Number.isSafeInteger(wholeInt) || !Number.isSafeInteger(fracInt)) {
    return null;
  }
  const total = wholeInt * 100 + fracInt;
  if (!Number.isSafeInteger(total)) {
    return null;
  }
  return total;
}

/**
 * Formats integer minor units as a clean major currency string without floating-point math.
 */
export function formatMinor(
  amountMinor: number,
  currency: CurrencyCode = 'INR',
  options?: { alwaysShowDecimals?: boolean; signed?: boolean }
): string {
  const safeMinor = Number.isFinite(amountMinor) ? Math.trunc(amountMinor) : 0;
  const meta = CURRENCIES[currency] ?? CURRENCIES.INR;
  const isNeg = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);
  const whole = Math.trunc(absMinor / 100);
  const frac = absMinor % 100;

  const formattedWhole = new Intl.NumberFormat(meta.locale, {
    maximumFractionDigits: 0,
  }).format(whole);

  const shouldShowDecimals = options?.alwaysShowDecimals || frac !== 0;
  const fracStr = shouldShowDecimals ? `.${String(frac).padStart(2, '0')}` : '';
  const sign = isNeg ? '-' : options?.signed && safeMinor > 0 ? '+' : '';

  return `${sign}${meta.symbol}${formattedWhole}${fracStr}`;
}

/**
 * Formats integer minor units into a plain editable major input string (e.g. 1250 -> "12.50", 900000 -> "9000").
 */
export function minorToInputString(amountMinor: number): string {
  const safeMinor = Math.trunc(amountMinor);
  const absMinor = Math.abs(safeMinor);
  const whole = Math.trunc(absMinor / 100);
  const frac = absMinor % 100;
  const prefix = safeMinor < 0 ? '-' : '';
  if (frac === 0) return `${prefix}${whole}`;
  return `${prefix}${whole}.${String(frac).padStart(2, '0')}`;
}

/**
 * Returns the YYYY-MM-DD calendar date in the given IANA timezone.
 */
export function getCalendarDateInTimeZone(date: Date, timeZone: string): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function isValidCalendarDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Computes the effective calendar date used to check member join/leave eligibility.
 * Pre-trip fixed costs anchor to the trip start date so Day-1 travelers are included
 * while later joiners are excluded by default.
 */
export function getEffectiveExpenseDate(
  expenseDate: string,
  isPreTrip: boolean,
  tripStartDate: string
): string {
  if (isPreTrip) {
    return tripStartDate;
  }
  return expenseDate;
}

/**
 * Checks whether a member's active trip window covers the given calendar date.
 * Rule: member.joinedAt <= expenseDate and (!member.leftAt || expenseDate <= member.leftAt).
 */
export function isMemberEligibleOnDate(
  member: Pick<TripMember, 'joinedAt' | 'leftAt'>,
  effectiveDate: string
): boolean {
  if (!isValidCalendarDate(member.joinedAt) || !isValidCalendarDate(effectiveDate)) {
    return false;
  }
  if (member.joinedAt > effectiveDate) {
    return false;
  }
  if (member.leftAt && isValidCalendarDate(member.leftAt) && effectiveDate > member.leftAt) {
    return false;
  }
  return true;
}

export function getDefaultParticipantIds(
  members: Array<Pick<TripMember, 'id' | 'joinedAt' | 'leftAt'>>,
  effectiveDate: string
): string[] {
  return members
    .filter((m) => isMemberEligibleOnDate(m, effectiveDate))
    .map((m) => m.id)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export interface InclusionEvaluation {
  valid: boolean;
  manuallyIncludedIds: string[];
  unauthorizedIds: string[];
}

/**
 * Validates selected participants against member join/leave windows.
 * Only Admins may include members outside their calendar window; those IDs are tracked
 * as manuallyIncludedIds so the UI renders the "manually included" label.
 */
export function evaluateParticipantInclusions(
  members: Array<Pick<TripMember, 'id' | 'joinedAt' | 'leftAt'>>,
  participantIds: string[],
  effectiveDate: string,
  isAdmin: boolean
): InclusionEvaluation {
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const manuallyIncludedIds: string[] = [];
  const unauthorizedIds: string[] = [];

  for (const id of new Set(participantIds)) {
    const member = memberMap.get(id);
    if (!member) {
      unauthorizedIds.push(id);
      continue;
    }
    if (!isMemberEligibleOnDate(member, effectiveDate)) {
      if (isAdmin) {
        manuallyIncludedIds.push(id);
      } else {
        unauthorizedIds.push(id);
      }
    }
  }

  manuallyIncludedIds.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  unauthorizedIds.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  return {
    valid: unauthorizedIds.length === 0,
    manuallyIncludedIds,
    unauthorizedIds,
  };
}

/**
 * Equal split using pure integer arithmetic:
 * Floors the base share and distributes leftover minor units one each
 * in stable sorted member ID order. Shares sum strictly to totalMinor.
 */
export function computeEqualSplit(
  totalMinor: number,
  participantIds: string[]
): Record<string, number> {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    throw new Error('Total amount must be a non-negative integer in minor units.');
  }
  const sortedIds = [...new Set(participantIds)].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  if (sortedIds.length === 0) {
    throw new Error('At least one participant is required to split an expense.');
  }

  const count = sortedIds.length;
  const remainder = totalMinor % count;
  const baseShare = (totalMinor - remainder) / count;

  const shares: Record<string, number> = {};
  for (let i = 0; i < count; i++) {
    shares[sortedIds[i]] = baseShare + (i < remainder ? 1 : 0);
  }
  return shares;
}

export interface ExactSplitValidation {
  valid: boolean;
  sumMinor: number;
  diffMinor: number; // totalMinor - sumMinor (positive = remaining, negative = over)
  error?: string;
}

/**
 * Validates an exact split: all shares must be non-negative integers and must sum strictly to totalMinor.
 */
export function validateExactSplit(
  totalMinor: number,
  sharesMinor: Record<string, number>,
  participantIds: string[]
): ExactSplitValidation {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    return {
      valid: false,
      sumMinor: 0,
      diffMinor: totalMinor,
      error: 'Expense amount must be greater than zero.',
    };
  }
  const uniqueIds = [...new Set(participantIds)];
  if (uniqueIds.length === 0) {
    return {
      valid: false,
      sumMinor: 0,
      diffMinor: totalMinor,
      error: 'Select at least one participant.',
    };
  }

  let sumMinor = 0;
  for (const id of uniqueIds) {
    const val = sharesMinor[id] ?? 0;
    if (!Number.isInteger(val) || val < 0) {
      return {
        valid: false,
        sumMinor,
        diffMinor: totalMinor - sumMinor,
        error: 'Each participant share must be a non-negative whole minor amount.',
      };
    }
    sumMinor += val;
  }

  const diffMinor = totalMinor - sumMinor;
  if (diffMinor !== 0) {
    return {
      valid: false,
      sumMinor,
      diffMinor,
      error: 'Exact shares must add up to the exact total amount.',
    };
  }

  return { valid: true, sumMinor, diffMinor: 0 };
}

export interface MemberBalance {
  memberId: string;
  paidMinor: number;
  shareMinor: number;
  netMinor: number; // paidMinor - shareMinor (+ means owed money, - means owes money)
}

/**
 * Computes net balances from saved expenses ONLY (never re-evaluating historical participants).
 * Net balance = total paid - total share.
 */
export function computeMemberBalances(
  memberIds: string[],
  expenses: Array<Pick<TripExpense, 'amountMinor' | 'payerMemberId' | 'sharesMinor'>>
): MemberBalance[] {
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();

  const allIds = new Set<string>(memberIds);
  for (const exp of expenses) {
    allIds.add(exp.payerMemberId);
    for (const pid of Object.keys(exp.sharesMinor)) {
      allIds.add(pid);
    }
  }

  for (const id of allIds) {
    paidMap.set(id, 0);
    shareMap.set(id, 0);
  }

  for (const exp of expenses) {
    paidMap.set(
      exp.payerMemberId,
      (paidMap.get(exp.payerMemberId) ?? 0) + exp.amountMinor
    );
    for (const [pid, share] of Object.entries(exp.sharesMinor)) {
      shareMap.set(pid, (shareMap.get(pid) ?? 0) + share);
    }
  }

  return [...allIds]
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((memberId) => {
      const paidMinor = paidMap.get(memberId) ?? 0;
      const shareMinor = shareMap.get(memberId) ?? 0;
      return {
        memberId,
        paidMinor,
        shareMinor,
        netMinor: paidMinor - shareMinor,
      };
    });
}

export interface SettlementTransfer {
  fromMemberId: string; // debtor
  toMemberId: string; // creditor
  amountMinor: number;
}

/**
 * Greedily settles a zero-sum list of balances by matching the largest debtor
 * to the largest creditor. Ties broken deterministically by memberId.
 */
function settleGroupGreedily(
  group: Array<{ memberId: string; netMinor: number }>
): SettlementTransfer[] {
  const creditors = group
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ memberId: b.memberId, amount: b.netMinor }));
  const debtors = group
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ memberId: b.memberId, amount: -b.netMinor }));

  const transfers: SettlementTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) =>
      b.amount !== a.amount
        ? b.amount - a.amount
        : a.memberId < b.memberId
        ? -1
        : a.memberId > b.memberId
        ? 1
        : 0
    );
    debtors.sort((a, b) =>
      b.amount !== a.amount
        ? b.amount - a.amount
        : a.memberId < b.memberId
        ? -1
        : a.memberId > b.memberId
        ? 1
        : 0
    );

    const creditor = creditors[0];
    const debtor = debtors[0];
    const payMinor = Math.min(creditor.amount, debtor.amount);

    if (payMinor > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountMinor: payMinor,
      });
    }

    creditor.amount -= payMinor;
    debtor.amount -= payMinor;

    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }

  return transfers;
}

/**
 * Minimizes the number of settlement transfers:
 * - For up to 15 non-zero balances: uses bitmask DP to partition into the maximum
 *   number of zero-sum subgroups, then settles each subgroup greedily.
 * - Above 15 non-zero balances: uses greedy largest debtor to largest creditor.
 */
export function computeOptimalSettlement(
  balances: Array<Pick<MemberBalance, 'memberId' | 'netMinor'>>
): SettlementTransfer[] {
  const nonZero = balances
    .filter((b) => b.netMinor !== 0)
    .map((b) => ({ memberId: b.memberId, netMinor: Math.trunc(b.netMinor) }))
    .sort((a, b) =>
      a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0
    );

  const n = nonZero.length;
  if (n === 0) return [];

  const totalNet = nonZero.reduce((acc, b) => acc + b.netMinor, 0);
  if (totalNet !== 0) {
    throw new Error(`Balances must sum to zero, got ${totalNet}`);
  }

  if (n > 15) {
    return settleGroupGreedily(nonZero);
  }

  const totalMasks = 1 << n;
  const subsetSum = new Int32Array(totalMasks);
  // Use Float64Array if sums could exceed 2^31-1; standard JS array or Float64Array is safe up to 2^53.
  const exactSum = new Float64Array(totalMasks);

  for (let mask = 1; mask < totalMasks; mask++) {
    const lsb = mask & -mask;
    const bitIdx = Math.clz32(lsb) ^ 31;
    exactSum[mask] = exactSum[mask ^ lsb] + nonZero[bitIdx].netMinor;
  }

  // dp[mask] = max zero-sum subgroups partitioning `mask` (-1 if unreachable)
  const dp = new Int16Array(totalMasks).fill(-1);
  const firstGroup = new Int32Array(totalMasks);
  dp[0] = 0;

  for (let mask = 1; mask < totalMasks; mask++) {
    if (exactSum[mask] !== 0) continue;

    // Default: entire mask as a single zero-sum subgroup
    dp[mask] = 1;
    firstGroup[mask] = mask;

    // Only enumerate submasks containing the lowest set bit of `mask`
    // to avoid duplicate symmetric partitions while guaranteeing optimality.
    const lsb = mask & -mask;
    const rest = mask ^ lsb;
    for (let subRest = rest; subRest > 0; subRest = (subRest - 1) & rest) {
      const sub = subRest | lsb;
      if (sub === mask) continue;
      if (exactSum[sub] === 0 && dp[mask ^ sub] > 0) {
        const candidate = 1 + dp[mask ^ sub];
        if (candidate > dp[mask]) {
          dp[mask] = candidate;
          firstGroup[mask] = sub;
        }
      }
    }
  }

  const groups: Array<Array<{ memberId: string; netMinor: number }>> = [];
  let remainingMask = totalMasks - 1;

  while (remainingMask > 0) {
    const groupMask = firstGroup[remainingMask] || remainingMask;
    const groupMembers: Array<{ memberId: string; netMinor: number }> = [];
    for (let i = 0; i < n; i++) {
      if ((groupMask & (1 << i)) !== 0) {
        groupMembers.push(nonZero[i]);
      }
    }
    groups.push(groupMembers);
    remainingMask ^= groupMask;
  }

  const allTransfers: SettlementTransfer[] = [];
  for (const group of groups) {
    allTransfers.push(...settleGroupGreedily(group));
  }

  allTransfers.sort((a, b) => {
    if (b.amountMinor !== a.amountMinor) return b.amountMinor - a.amountMinor;
    if (a.fromMemberId !== b.fromMemberId) {
      return a.fromMemberId < b.fromMemberId ? -1 : 1;
    }
    return a.toMemberId < b.toMemberId ? -1 : a.toMemberId > b.toMemberId ? 1 : 0;
  });

  return allTransfers;
}

/**
 * Checks whether a member has any involvement in existing expenses (as payer or participant).
 * Members with expenses must never be deleted.
 */
export function memberHasExpenses(
  memberId: string,
  expenses: Array<Pick<TripExpense, 'payerMemberId' | 'participantIds' | 'sharesMinor'>>
): boolean {
  return expenses.some(
    (e) =>
      e.payerMemberId === memberId ||
      e.participantIds.includes(memberId) ||
      Object.prototype.hasOwnProperty.call(e.sharesMinor, memberId)
  );
}

export interface CategorySummaryItem {
  category: ExpenseCategory;
  totalMinor: number;
  count: number;
}

export interface DayWiseSummaryItem {
  key: string; // 'PRE_TRIP' or YYYY-MM-DD
  label: string;
  totalMinor: number;
  count: number;
}

export function buildTripSummaryData(
  members: TripMember[],
  expenses: TripExpense[]
) {
  const totalCostMinor = expenses.reduce((sum, e) => sum + e.amountMinor, 0);
  const balances = computeMemberBalances(
    members.map((m) => m.id),
    expenses
  );
  const settlements = computeOptimalSettlement(balances);

  const categoryTotals = new Map<ExpenseCategory, { totalMinor: number; count: number }>();
  const categories: ExpenseCategory[] = [
    'stay',
    'food',
    'transport',
    'activities',
    'shopping',
    'other',
  ];
  for (const c of categories) {
    categoryTotals.set(c, { totalMinor: 0, count: 0 });
  }

  const dayMap = new Map<string, { totalMinor: number; count: number; isPreTrip: boolean }>();

  for (const exp of expenses) {
    const cat = categoryTotals.get(exp.category) ?? { totalMinor: 0, count: 0 };
    cat.totalMinor += exp.amountMinor;
    cat.count += 1;
    categoryTotals.set(exp.category, cat);

    const dayKey = exp.isPreTrip ? 'PRE_TRIP' : exp.date;
    const prevDay = dayMap.get(dayKey) ?? {
      totalMinor: 0,
      count: 0,
      isPreTrip: exp.isPreTrip,
    };
    prevDay.totalMinor += exp.amountMinor;
    prevDay.count += 1;
    dayMap.set(dayKey, prevDay);
  }

  const categoryBreakdown: CategorySummaryItem[] = categories
    .map((category) => ({
      category,
      totalMinor: categoryTotals.get(category)?.totalMinor ?? 0,
      count: categoryTotals.get(category)?.count ?? 0,
    }))
    .filter((item) => item.totalMinor > 0);

  const dayWiseBreakdown: DayWiseSummaryItem[] = [...dayMap.entries()]
    .sort(([aKey, aVal], [bKey, bVal]) => {
      if (aVal.isPreTrip !== bVal.isPreTrip) return aVal.isPreTrip ? -1 : 1;
      return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
    })
    .map(([key, val]) => ({
      key,
      label: val.isPreTrip ? 'Pre-trip' : key,
      totalMinor: val.totalMinor,
      count: val.count,
    }));

  return {
    totalCostMinor,
    balances,
    settlements,
    categoryBreakdown,
    dayWiseBreakdown,
  };
}
