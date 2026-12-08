'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { buildTripSummaryData, formatMinor } from '@/lib/money';
import { closeTrip } from '@/lib/trip-service';
import { VersionConflictError } from '@/lib/firestore-errors';
import { EXPENSE_CATEGORIES } from './ExpenseSheet';
import { useTheme } from './ThemeProvider';
import type { Trip, TripExpense, TripMember } from '@/lib/types';

interface SummaryTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  currentUid: string;
  isAdmin: boolean;
}

const CHART_PALETTE = [
  '#4F46E5',
  '#059669',
  '#D97706',
  '#E11D48',
  '#0284C7',
  '#7C3AED',
];

export function SummaryTab({
  trip,
  members,
  expenses,
  currentUid,
  isAdmin,
}: SummaryTabProps) {
  const { theme } = useTheme();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const summary = useMemo(
    () => buildTripSummaryData(members, expenses),
    [members, expenses]
  );

  const perPersonAvgMinor = useMemo(() => {
    if (members.length === 0) return 0;
    return Math.trunc(summary.totalCostMinor / members.length);
  }, [summary.totalCostMinor, members.length]);

  const categoryChartData = useMemo(
    () =>
      summary.categoryBreakdown.map((item) => ({
        name:
          EXPENSE_CATEGORIES.find((c) => c.id === item.category)?.label ??
          item.category,
        amountMajor: item.totalMinor / 100,
        amountMinor: item.totalMinor,
      })),
    [summary.categoryBreakdown]
  );

  const dayChartData = useMemo(
    () =>
      summary.dayWiseBreakdown.map((d) => ({
        name: d.key === 'PRE_TRIP' ? 'Pre-trip' : d.label.slice(5),
        amountMajor: d.totalMinor / 100,
        amountMinor: d.totalMinor,
      })),
    [summary.dayWiseBreakdown]
  );

  const paidVsConsumedData = useMemo(
    () =>
      summary.balances.map((b) => ({
        name: memberMap.get(b.memberId)?.displayName || b.memberId,
        Paid: b.paidMinor / 100,
        Consumed: b.shareMinor / 100,
        paidMinor: b.paidMinor,
        shareMinor: b.shareMinor,
      })),
    [summary.balances, memberMap]
  );

  const axisColor = theme === 'dark' ? '#94A3B8' : '#64748B';
  const gridColor = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tooltipBg = theme === 'dark' ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = theme === 'dark' ? '#334155' : '#E2E8F0';

  const handleConfirmClose = async () => {
    if (!isAdmin || trip.isClosed || closing) return;
    setClosing(true);
    setErrorMsg(null);
    try {
      await closeTrip(trip.id, trip.version, currentUid);
      setConfirmOpen(false);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to close trip.'
        );
      }
      setConfirmOpen(false);
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner + Admin Close Trip Trigger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {trip.isClosed ? (
              <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            ) : null}
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {trip.isClosed ? 'Trip Closed (Read-Only)' : 'Trip Summary & Settlement'}
            </h2>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {trip.isClosed
              ? 'All route stops, members, and expenses are permanently locked.'
              : isAdmin
              ? 'Close the trip once everyone has logged their final bills to lock the ledger.'
              : 'Live summary of all trip spending and minimum-transfer settlements.'}
          </p>
        </div>

        {isAdmin && !trip.isClosed ? (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 text-sm font-semibold rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4" />
            Close trip
          </button>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total cost</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {formatMinor(summary.totalCostMinor, trip.currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Avg per traveler
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {formatMinor(perPersonAvgMinor, trip.currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Expenses logged
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {expenses.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Transfers needed
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {summary.settlements.length}
          </p>
        </div>
      </div>

      {expenses.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Add expenses to generate category, day-wise, and paid-vs-consumed
          charts.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Category Breakdown Chart */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Spend by Category
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} layout="vertical" margin={{ left: 12, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis type="number" tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={84}
                    tick={{ fill: axisColor, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '12px',
                    }}
                    formatter={(_val, _name, item) => [
                      formatMinor(item.payload.amountMinor, trip.currency),
                      'Spend',
                    ]}
                  />
                  <Bar dataKey="amountMajor" radius={[0, 6, 6, 0]}>
                    {categoryChartData.map((_, i) => (
                      <Cell
                        key={i}
                        fill={CHART_PALETTE[i % CHART_PALETTE.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Day-wise Spend Chart */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Day-Wise Spend
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dayChartData} margin={{ left: 4, right: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis tick={{ fill: axisColor, fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '12px',
                    }}
                    formatter={(_val, _name, item) => [
                      formatMinor(item.payload.amountMinor, trip.currency),
                      'Day Spend',
                    ]}
                  />
                  <Bar dataKey="amountMajor" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Paid vs Consumed Chart */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Paid vs. Consumed per Traveler
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paidVsConsumedData} margin={{ left: 4, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 12 }} />
                  <YAxis tick={{ fill: axisColor, fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '12px',
                    }}
                    formatter={(val, name, item) => {
                      const minor =
                        name === 'Paid'
                          ? item.payload.paidMinor
                          : item.payload.shareMinor;
                      return [formatMinor(minor, trip.currency), String(name)];
                    }}
                  />
                  <Legend />
                  <Bar dataKey="Paid" fill="#059669" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Consumed" fill="#6366F1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Per-person Spend & Final Settlement Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Per-Person Breakdown
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {summary.balances.map((b) => (
              <div
                key={b.memberId}
                className="py-3 flex items-center justify-between text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {memberMap.get(b.memberId)?.displayName || b.memberId}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    Paid {formatMinor(b.paidMinor, trip.currency)} · Consumed{' '}
                    {formatMinor(b.shareMinor, trip.currency)}
                  </p>
                </div>
                <span
                  className={`font-mono-tabular font-semibold ${
                    b.netMinor > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : b.netMinor < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formatMinor(b.netMinor, trip.currency, { signed: true })}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Final Settlement Plan
          </h3>
          {summary.settlements.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No transfers needed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.settlements.map((t, i) => (
                <div
                  key={`${t.fromMemberId}-${t.toMemberId}-${i}`}
                  className="py-3 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {memberMap.get(t.fromMemberId)?.displayName ||
                        t.fromMemberId}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {memberMap.get(t.toMemberId)?.displayName || t.toMemberId}
                    </span>
                  </div>
                  <span className="font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                    {formatMinor(t.amountMinor, trip.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Close Trip Confirmation Modal */}
      <AnimatePresence>
        {confirmOpen ? (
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
              <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Close {trip.name}?
                </h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Closing a trip makes the route, members, and expenses
                permanently read-only and deactivates the join code{' '}
                <span className="font-mono-tabular font-semibold">
                  {trip.joinCode}
                </span>
                .
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="min-h-[44px] px-4 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={closing}
                  onClick={() => void handleConfirmClose()}
                  className="min-h-[44px] px-5 text-sm font-semibold rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-60"
                >
                  {closing ? 'Closing...' : 'Confirm & lock trip'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
