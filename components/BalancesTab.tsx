'use client';

import React, { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Scale } from 'lucide-react';
import {
  computeMemberBalances,
  computeOptimalSettlement,
  formatMinor,
} from '@/lib/money';
import { MembersAndSettingsPanel } from './MembersAndSettingsPanel';
import type { Trip, TripExpense, TripMember } from '@/lib/types';

interface BalancesTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  currentUid: string;
  isAdmin: boolean;
}

export function BalancesTab({
  trip,
  members,
  expenses,
  currentUid,
  isAdmin,
}: BalancesTabProps) {
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const balances = useMemo(
    () =>
      computeMemberBalances(
        members.map((m) => m.id),
        expenses
      ),
    [members, expenses]
  );

  const settlements = useMemo(
    () => computeOptimalSettlement(balances),
    [balances]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-6">
        {/* Live Net Balances */}
        <section className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                Live Net{' '}
                <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                  Balances
                </span>
              </h2>
              <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                Net balance = total paid − total share
              </p>
            </div>
            <Scale className="w-5 h-5 text-[#2E6245] dark:text-[#66B987]" />
          </div>

          <div className="divide-y divide-[#EFECE3] dark:divide-[#1E3429]">
            {balances.map((b) => {
              const member = memberMap.get(b.memberId);
              const statusText =
                b.netMinor > 0
                  ? 'gets back'
                  : b.netMinor < 0
                  ? 'owes'
                  : 'settled';
              return (
                <div
                  key={b.memberId}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm sm:text-base text-[#18291F] dark:text-[#F4F1EA] truncate">
                      {member?.displayName || b.memberId}
                    </p>
                    <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                      Paid {formatMinor(b.paidMinor, trip.currency)} · Share{' '}
                      {formatMinor(b.shareMinor, trip.currency)}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono-tabular text-base font-bold ${
                        b.netMinor > 0
                          ? 'text-[#1F6E43] dark:text-[#52B788]'
                          : b.netMinor < 0
                          ? 'text-[#C2412D] dark:text-[#FB7185]'
                          : 'text-[#5B6B60] dark:text-[#9BB0A2]'
                      }`}
                    >
                      {formatMinor(b.netMinor, trip.currency, { signed: true })}
                    </p>
                    <p className="text-[11px] text-[#5B6B60] dark:text-[#9BB0A2]">
                      {statusText}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Minimum-Transfer Settlement Plan */}
        <section className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
          <div>
            <h2 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
              Suggested Settlement Plan
            </h2>
            <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
              Minimized transfers ({settlements.length}{' '}
              {settlements.length === 1 ? 'payment' : 'payments'})
            </p>
          </div>

          {settlements.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-[#1F6E43] dark:text-[#52B788] mx-auto" />
              <p className="text-sm font-medium text-[#18291F] dark:text-[#F4F1EA]">
                All balances are settled
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE3] dark:divide-[#1E3429]">
              {settlements.map((t, idx) => {
                const fromName =
                  memberMap.get(t.fromMemberId)?.displayName || t.fromMemberId;
                const toName =
                  memberMap.get(t.toMemberId)?.displayName || t.toMemberId;
                return (
                  <div
                    key={`${t.fromMemberId}-${t.toMemberId}-${idx}`}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 text-sm sm:text-base min-w-0">
                      <span className="font-semibold text-[#18291F] dark:text-[#F4F1EA] truncate">
                        {fromName}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#5B6B60] dark:text-[#9BB0A2] shrink-0" />
                      <span className="font-semibold text-[#18291F] dark:text-[#F4F1EA] truncate">
                        {toName}
                      </span>
                    </div>
                    <span className="font-mono-tabular font-bold text-base text-[#1D3A2A] dark:text-[#66B987] shrink-0">
                      {formatMinor(t.amountMinor, trip.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Members & Settings */}
      <div className="lg:col-span-5">
        <MembersAndSettingsPanel
          trip={trip}
          members={members}
          expenses={expenses}
          currentUid={currentUid}
          isAdmin={isAdmin}
        />
      </div>
    </div>
  );
}
