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

const LIGHT_CHART_PALETTE = [
  '#1D3A2A',
  '#3B624B',
  '#C88A36',
  '#2A6F7B',
  '#B45309',
  '#6B705C',
];

const DARK_CHART_PALETTE = [
  '#66B987',
  '#4D9B6E',
  '#E0A95B',
  '#56B4C4',
  '#E68A4C',
  '#9DB09E',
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

  const isDark = theme === 'dark';
  const chartPalette = isDark ? DARK_CHART_PALETTE : LIGHT_CHART_PALETTE;
  const primaryBarColor = isDark ? '#66B987' : '#1D3A2A';
  const secondaryBarColor = isDark ? '#E0A95B' : '#C88A36';
  const axisColor = isDark ? '#9BB0A2' : '#5B6B60';
  const gridColor = isDark ? '#1E3429' : '#E4DFD3';
  const tooltipBg = isDark ? '#122019' : '#FFFFFF';
  const tooltipBorder = isDark ? '#243D30' : '#E4DFD3';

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
      <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {trip.isClosed ? (
              <Lock className="w-4 h-4 text-[#2E6245] dark:text-[#66B987]" />
            ) : null}
            <h2 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
              {trip.isClosed ? (
                'Trip Closed (Read-Only)'
              ) : (
                <>
                  Trip Summary &amp;{' '}
                  <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                    Settlement
                  </span>
                </>
              )}
            </h2>
          </div>
          <p className="text-sm text-[#5B6B60] dark:text-[#9BB0A2]">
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
            className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4" />
            Close trip
          </button>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185]">
          {errorMsg}
        </div>
      ) : null}

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">Total cost</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA] mt-1">
            {formatMinor(summary.totalCostMinor, trip.currency)}
          </p>
        </div>
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
            Avg per traveler
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA] mt-1">
            {formatMinor(perPersonAvgMinor, trip.currency)}
          </p>
        </div>
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
            Expenses logged
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA] mt-1">
            {expenses.length}
          </p>
        </div>
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
            Transfers needed
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA] mt-1">
            {summary.settlements.length}
          </p>
        </div>
      </div>

      {expenses.length === 0 ? (
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-10 text-center text-sm text-[#5B6B60] dark:text-[#9BB0A2]">
          Add expenses to generate category, day-wise, and paid-vs-consumed
          charts.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Category Breakdown Chart */}
          <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
            <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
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
                        fill={chartPalette[i % chartPalette.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Day-wise Spend Chart */}
          <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
            <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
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
                  <Bar dataKey="amountMajor" fill={primaryBarColor} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Paid vs Consumed Chart */}
          <div className="lg:col-span-2 bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
            <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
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
                    formatter={(_val, name, item) => {
                      const minor =
                        name === 'Paid'
                          ? item.payload.paidMinor
                          : item.payload.shareMinor;
                      return [formatMinor(minor, trip.currency), String(name)];
                    }}
                  />
                  <Legend />
                  <Bar dataKey="Paid" fill={primaryBarColor} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Consumed" fill={secondaryBarColor} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Per-person Spend & Final Settlement Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
            Per-Person Breakdown
          </h3>
          <div className="divide-y divide-[#EFECE3] dark:divide-[#1E3429]">
            {summary.balances.map((b) => (
              <div
                key={b.memberId}
                className="py-3 flex items-center justify-between text-sm"
              >
                <div>
                  <p className="font-medium text-[#18291F] dark:text-[#F4F1EA]">
                    {memberMap.get(b.memberId)?.displayName || b.memberId}
                  </p>
                  <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                    Paid {formatMinor(b.paidMinor, trip.currency)} · Consumed{' '}
                    {formatMinor(b.shareMinor, trip.currency)}
                  </p>
                </div>
                <span
                  className={`font-mono-tabular font-semibold ${
                    b.netMinor > 0
                      ? 'text-[#1F6E43] dark:text-[#52B788]'
                      : b.netMinor < 0
                      ? 'text-[#C2412D] dark:text-[#FB7185]'
                      : 'text-[#5B6B60] dark:text-[#9BB0A2]'
                  }`}
                >
                  {formatMinor(b.netMinor, trip.currency, { signed: true })}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
            Final Settlement Plan
          </h3>
          {summary.settlements.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-[#1F6E43] dark:text-[#52B788] mx-auto" />
              <p className="text-sm text-[#47594D] dark:text-[#B5C6BA]">
                No transfers needed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE3] dark:divide-[#1E3429]">
              {summary.settlements.map((t, i) => (
                <div
                  key={`${t.fromMemberId}-${t.toMemberId}-${i}`}
                  className="py-3 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-[#18291F] dark:text-[#F4F1EA] truncate">
                      {memberMap.get(t.fromMemberId)?.displayName ||
                        t.fromMemberId}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#5B6B60] dark:text-[#9BB0A2] shrink-0" />
                    <span className="font-medium text-[#18291F] dark:text-[#F4F1EA] truncate">
                      {memberMap.get(t.toMemberId)?.displayName || t.toMemberId}
                    </span>
                  </div>
                  <span className="font-mono-tabular font-bold text-[#1D3A2A] dark:text-[#66B987] shrink-0">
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
              className="w-full sm:max-w-md bg-[#FFFFFF] dark:bg-[#122019] rounded-t-3xl sm:rounded-3xl border border-[#E4DFD3] dark:border-[#1E3429] p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                  Close {trip.name}?
                </h3>
              </div>
              <p className="text-sm text-[#47594D] dark:text-[#B5C6BA] leading-relaxed">
                Closing a trip makes the route, members, and expenses
                permanently read-only and deactivates the join code{' '}
                <span className="font-mono-tabular font-semibold text-[#18291F] dark:text-[#F4F1EA]">
                  {trip.joinCode}
                </span>
                .
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="min-h-[44px] px-4 text-sm font-medium rounded-full text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={closing}
                  onClick={() => void handleConfirmClose()}
                  className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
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
