import { describe, expect, it } from 'vitest';
import {
  computeEqualSplit,
  computeMemberBalances,
  computeOptimalSettlement,
  evaluateParticipantInclusions,
  formatMinor,
  getDefaultParticipantIds,
  getEffectiveExpenseDate,
  isMemberEligibleOnDate,
  memberHasExpenses,
  parseMajorToMinor,
  validateExactSplit,
} from '../money';
import type { TripExpense, TripMember } from '../types';

const makeMember = (
  id: string,
  joinedAt: string,
  leftAt: string | null = null,
  role: 'admin' | 'member' = 'member'
): TripMember => ({
  id,
  displayName: id,
  role,
  joinedAt,
  leftAt,
  version: 1,
});

describe('integer parsing & formatting', () => {
  it('parses major decimal strings into integer minor units without floating-point drift', () => {
    expect(parseMajorToMinor('19.99')).toBe(1999);
    expect(parseMajorToMinor('0.1')).toBe(10);
    expect(parseMajorToMinor('9,000.50')).toBe(900050);
    expect(parseMajorToMinor('0.01')).toBe(1);
    expect(parseMajorToMinor('12.345')).toBeNull();
    expect(parseMajorToMinor('-5')).toBeNull();
  });

  it('formats minor units cleanly in INR and other currencies', () => {
    expect(formatMinor(900000, 'INR')).toBe('₹9,000');
    expect(formatMinor(290050, 'INR')).toBe('₹2,900.50');
    expect(formatMinor(-170000, 'INR')).toBe('-₹1,700');
    expect(formatMinor(4999, 'USD')).toBe('$49.99');
  });
});

describe('equal and exact splits', () => {
  it('splits uneven amounts with floored shares and deterministic remainder by sorted member ID', () => {
    // 100 paise (₹1.00) split 3 ways: 34, 33, 33 in sorted ID order
    const shares = computeEqualSplit(100, ['karan', 'aman', 'riya']);
    expect(shares).toEqual({
      aman: 34,
      karan: 33,
      riya: 33,
    });
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBe(100);

    // 1000 paise (₹10.00) split 7 ways: 142*7 = 994, remainder 6 -> first 6 get 143, last gets 142
    const seven = computeEqualSplit(1000, ['g', 'f', 'e', 'd', 'c', 'b', 'a']);
    expect(seven).toEqual({
      a: 143,
      b: 143,
      c: 143,
      d: 143,
      e: 143,
      f: 143,
      g: 142,
    });
    expect(Object.values(seven).reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('blocks exact split unless shares sum exactly to totalMinor', () => {
    expect(
      validateExactSplit(1000, { aman: 600, riya: 399 }, ['aman', 'riya'])
    ).toMatchObject({ valid: false, sumMinor: 999, diffMinor: 1 });

    expect(
      validateExactSplit(1000, { aman: 600, riya: 400 }, ['aman', 'riya'])
    ).toEqual({ valid: true, sumMinor: 1000, diffMinor: 0 });
  });
});

describe('late joiner, early leaver, and admin manual inclusion', () => {
  const members = [
    makeMember('aman', '2026-10-10', null, 'admin'),
    makeMember('riya', '2026-10-10', '2026-10-13'), // early leaver after Day 4
    makeMember('karan', '2026-10-10', null),
    makeMember('neha', '2026-10-13', null), // late joiner on Day 4
  ];

  it('selects default participants based on calendar date window', () => {
    // Day 2: Aman, Karan, Riya (Neha has not joined yet)
    expect(getDefaultParticipantIds(members, '2026-10-11')).toEqual([
      'aman',
      'karan',
      'riya',
    ]);
    // Day 4: All four (Riya leaves at end of Day 4, Neha joined Day 4)
    expect(getDefaultParticipantIds(members, '2026-10-13')).toEqual([
      'aman',
      'karan',
      'neha',
      'riya',
    ]);
    // Day 5: Riya left on 2026-10-13, so only Aman, Karan, Neha
    expect(getDefaultParticipantIds(members, '2026-10-14')).toEqual([
      'aman',
      'karan',
      'neha',
    ]);
  });

  it('anchors pre-trip fixed costs to trip startDate for default eligibility', () => {
    const effective = getEffectiveExpenseDate('2026-10-01', true, '2026-10-10');
    expect(effective).toBe('2026-10-10');
    expect(getDefaultParticipantIds(members, effective)).toEqual([
      'aman',
      'karan',
      'riya',
    ]);
  });

  it('allows only Admin to manually include out-of-window members and flags them', () => {
    const memberAttempt = evaluateParticipantInclusions(
      members,
      ['aman', 'neha'],
      '2026-10-11',
      false
    );
    expect(memberAttempt.valid).toBe(false);
    expect(memberAttempt.unauthorizedIds).toEqual(['neha']);

    const adminAttempt = evaluateParticipantInclusions(
      members,
      ['aman', 'neha'],
      '2026-10-11',
      true
    );
    expect(adminAttempt.valid).toBe(true);
    expect(adminAttempt.manuallyIncludedIds).toEqual(['neha']);
  });

  it('never alters saved expense shares when a member later joins or leaves', () => {
    const savedExpense: TripExpense = {
      id: 'exp1',
      title: 'Jaipur Hotel',
      amountMinor: 900000,
      category: 'stay',
      date: '2026-10-10',
      isFixedCost: false,
      isPreTrip: false,
      payerMemberId: 'aman',
      splitMode: 'equal',
      participantIds: ['aman', 'karan', 'riya'],
      sharesMinor: computeEqualSplit(900000, ['aman', 'karan', 'riya']),
      manuallyIncludedIds: [],
      createdByUid: 'u1',
      version: 1,
    };

    // Even if Riya's leftAt is changed retroactively or Neha joins, saved expense keeps its shares
    const updatedMembers = [
      makeMember('aman', '2026-10-10'),
      makeMember('riya', '2026-10-10', '2026-10-09'),
      makeMember('karan', '2026-10-10'),
      makeMember('neha', '2026-10-10'),
    ];
    const balances = computeMemberBalances(
      updatedMembers.map((m) => m.id),
      [savedExpense]
    );
    expect(balances.find((b) => b.memberId === 'neha')?.shareMinor).toBe(0);
    expect(balances.find((b) => b.memberId === 'riya')?.shareMinor).toBe(300000);
  });
});

describe('settlement scenarios', () => {
  it('solves the exact prompt test case: Aman 9000, Riya 2400, Karan 1200 (in paise & rupees)', () => {
    // Using paise (x100) AND exact major integers (9000, 2400, 1200) — both scale identically.
    const expenses: Array<
      Pick<TripExpense, 'amountMinor' | 'payerMemberId' | 'sharesMinor'>
    > = [
      {
        payerMemberId: 'aman',
        amountMinor: 9000_00,
        sharesMinor: computeEqualSplit(9000_00, ['aman', 'riya', 'karan']),
      },
      {
        payerMemberId: 'riya',
        amountMinor: 2400_00,
        sharesMinor: computeEqualSplit(2400_00, ['aman', 'riya', 'karan']),
      },
      {
        payerMemberId: 'karan',
        amountMinor: 1200_00,
        sharesMinor: computeEqualSplit(1200_00, ['aman', 'riya', 'karan', 'neha']),
      },
    ];

    const balances = computeMemberBalances(
      ['aman', 'riya', 'karan', 'neha'],
      expenses
    );

    expect(balances).toEqual([
      { memberId: 'aman', paidMinor: 9000_00, shareMinor: 4100_00, netMinor: 4900_00 },
      { memberId: 'karan', paidMinor: 1200_00, shareMinor: 4100_00, netMinor: -2900_00 },
      { memberId: 'neha', paidMinor: 0, shareMinor: 300_00, netMinor: -300_00 },
      { memberId: 'riya', paidMinor: 2400_00, shareMinor: 4100_00, netMinor: -1700_00 },
    ]);

    const transfers = computeOptimalSettlement(balances);
    expect(transfers).toEqual([
      { fromMemberId: 'karan', toMemberId: 'aman', amountMinor: 2900_00 },
      { fromMemberId: 'riya', toMemberId: 'aman', amountMinor: 1700_00 },
      { fromMemberId: 'neha', toMemberId: 'aman', amountMinor: 300_00 },
    ]);
  });

  it('handles payer NOT in split and partial split correctly', () => {
    const expenses: Array<
      Pick<TripExpense, 'amountMinor' | 'payerMemberId' | 'sharesMinor'>
    > = [
      {
        // Aman pays 1000 solely for Riya & Karan (Aman NOT in split)
        payerMemberId: 'aman',
        amountMinor: 1000,
        sharesMinor: computeEqualSplit(1000, ['riya', 'karan']),
      },
    ];
    const balances = computeMemberBalances(['aman', 'riya', 'karan'], expenses);
    expect(balances.find((b) => b.memberId === 'aman')?.netMinor).toBe(1000);
    expect(balances.find((b) => b.memberId === 'riya')?.netMinor).toBe(-500);
    expect(balances.find((b) => b.memberId === 'karan')?.netMinor).toBe(-500);

    const transfers = computeOptimalSettlement(balances);
    expect(transfers).toHaveLength(2);
  });

  it('cancels circular debts cleanly', () => {
    // A pays 1000 for B; B pays 1000 for C; C pays 1000 for A -> all net 0
    const expenses: Array<
      Pick<TripExpense, 'amountMinor' | 'payerMemberId' | 'sharesMinor'>
    > = [
      { payerMemberId: 'a', amountMinor: 1000, sharesMinor: { b: 1000 } },
      { payerMemberId: 'b', amountMinor: 1000, sharesMinor: { c: 1000 } },
      { payerMemberId: 'c', amountMinor: 1000, sharesMinor: { a: 1000 } },
    ];
    const balances = computeMemberBalances(['a', 'b', 'c'], expenses);
    expect(balances.every((b) => b.netMinor === 0)).toBe(true);
    expect(computeOptimalSettlement(balances)).toEqual([]);
  });

  it('uses bitmask DP to find maximum zero-sum subgroups (fewer payments than pure greedy)', () => {
    // Classic counterexample where naive greedy makes 4 transfers, optimal DP makes 3:
    // Subgroup 1: A(+10), B(-10) -> 1 transfer
    // Subgroup 2: C(+7), D(-3), E(-4) -> 2 transfers
    // Total optimal transfers = 3 (not 4).
    // Note: if greedy picked largest creditor A(+10) and largest debtor E(-4) first,
    // it would mix subgroups and produce 4 transfers!
    const balances = [
      { memberId: 'a', netMinor: 10 },
      { memberId: 'b', netMinor: -10 },
      { memberId: 'c', netMinor: 7 },
      { memberId: 'd', netMinor: -3 },
      { memberId: 'e', netMinor: -4 },
    ];
    const transfers = computeOptimalSettlement(balances);
    expect(transfers).toHaveLength(3);
    // Verify net effect matches balances
    const check = new Map<string, number>();
    for (const t of transfers) {
      check.set(t.fromMemberId, (check.get(t.fromMemberId) ?? 0) - t.amountMinor);
      check.set(t.toMemberId, (check.get(t.toMemberId) ?? 0) + t.amountMinor);
    }
    for (const b of balances) {
      expect(check.get(b.memberId)).toBe(b.netMinor);
    }
  });

  it('falls back to greedy above 15 non-zero balances cleanly', () => {
    const balances = [];
    for (let i = 1; i <= 17; i++) {
      balances.push({ memberId: `d${String(i).padStart(2, '0')}`, netMinor: -100 });
    }
    balances.push({ memberId: 'creditor', netMinor: 1700 });

    const transfers = computeOptimalSettlement(balances);
    expect(transfers).toHaveLength(17);
    expect(transfers.reduce((s, t) => s + t.amountMinor, 0)).toBe(1700);
  });

  it('identifies members who have expenses so they cannot be deleted', () => {
    const exp = {
      payerMemberId: 'aman',
      participantIds: ['aman', 'riya'],
      sharesMinor: { aman: 500, riya: 500 },
    };
    expect(memberHasExpenses('aman', [exp])).toBe(true);
    expect(memberHasExpenses('riya', [exp])).toBe(true);
    expect(memberHasExpenses('neha', [exp])).toBe(false);
  });

  it('checks isMemberEligibleOnDate edge cases', () => {
    const neha = makeMember('neha', '2026-10-13', '2026-10-15');
    expect(isMemberEligibleOnDate(neha, '2026-10-12')).toBe(false);
    expect(isMemberEligibleOnDate(neha, '2026-10-13')).toBe(true);
    expect(isMemberEligibleOnDate(neha, '2026-10-15')).toBe(true);
    expect(isMemberEligibleOnDate(neha, '2026-10-16')).toBe(false);
  });
});
