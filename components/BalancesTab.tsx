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
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Live Net Balances
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Net balance = total paid − total share
              </p>
            </div>
            <Scale className="w-5 h-5 text-slate-400" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                    <p className="font-medium text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                      {member?.displayName || b.memberId}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      Paid {formatMinor(b.paidMinor, trip.currency)} · Share{' '}
                      {formatMinor(b.shareMinor, trip.currency)}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono-tabular text-base font-bold ${
                        b.netMinor > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : b.netMinor < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {formatMinor(b.netMinor, trip.currency, { signed: true })}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {statusText}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Minimum-Transfer Settlement Plan */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Suggested Settlement Plan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Minimized transfers ({settlements.length}{' '}
              {settlements.length === 1 ? 'payment' : 'payments'})
            </p>
          </div>

          {settlements.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                All balances are settled
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {fromName}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {toName}
                      </span>
                    </div>
                    <span className="font-mono-tabular font-bold text-base text-indigo-600 dark:text-indigo-400 shrink-0">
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
