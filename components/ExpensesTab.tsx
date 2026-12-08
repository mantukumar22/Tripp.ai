'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { computeMemberBalances, formatMinor } from '@/lib/money';
import { deleteTripExpense } from '@/lib/trip-service';
import { VersionConflictError } from '@/lib/firestore-errors';
import { EXPENSE_CATEGORIES, ExpenseSheet } from './ExpenseSheet';
import type {
  ExpenseCategory,
  Trip,
  TripExpense,
  TripMember,
} from '@/lib/types';

interface ExpensesTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  currentMemberId: string | null;
  currentUid: string;
  isAdmin: boolean;
}

export function ExpensesTab({
  trip,
  members,
  expenses,
  currentMemberId,
  currentUid,
  isAdmin,
}: ExpensesTabProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>(
    'all'
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TripExpense | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const totalCostMinor = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amountMinor, 0),
    [expenses]
  );

  const myBalance = useMemo(
    () =>
      currentMemberId
        ? balances.find((b) => b.memberId === currentMemberId)
        : undefined,
    [balances, currentMemberId]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...expenses]
      .sort((a, b) => {
        if (a.isPreTrip !== b.isPreTrip) return a.isPreTrip ? -1 : 1;
        if (a.date !== b.date) return a.date > b.date ? -1 : 1;
        return a.title < b.title ? -1 : 1;
      })
      .filter((e) => {
        if (categoryFilter !== 'all' && e.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        const payerName =
          memberMap.get(e.payerMemberId)?.displayName.toLowerCase() ?? '';
        return (
          e.title.toLowerCase().includes(q) ||
          payerName.includes(q) ||
          e.category.toLowerCase().includes(q)
        );
      });
  }, [expenses, search, categoryFilter, memberMap]);

  const handleDelete = async (expense: TripExpense) => {
    if (trip.isClosed || busyId) return;
    setBusyId(expense.id);
    setConflictMsg(null);
    setErrorMsg(null);
    try {
      await deleteTripExpense(trip.id, expense);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to delete expense.'
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
            Total trip spend
          </p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA] mt-1">
            {formatMinor(totalCostMinor, trip.currency)}
          </p>
        </div>
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 shadow-xs">
          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
            Your net balance
          </p>
          <p
            className={`font-mono-tabular text-xl sm:text-2xl font-bold mt-1 ${
              !myBalance || myBalance.netMinor === 0
                ? 'text-[#18291F] dark:text-[#F4F1EA]'
                : myBalance.netMinor > 0
                ? 'text-[#1F6E43] dark:text-[#52B788]'
                : 'text-[#C2412D] dark:text-[#FB7185]'
            }`}
          >
            {myBalance
              ? formatMinor(myBalance.netMinor, trip.currency, { signed: true })
              : '—'}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
              Logged entries
            </p>
            <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#18291F] dark:text-[#F4F1EA] mt-1">
              {expenses.length}
            </p>
          </div>
          {!trip.isClosed ? (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setSheetOpen(true);
              }}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add expense
            </button>
          ) : null}
        </div>
      </div>

      {conflictMsg ? (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {conflictMsg}
          </span>
          <button
            type="button"
            onClick={() => setConflictMsg(null)}
            className="min-h-[44px] px-3 font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185]">
          {errorMsg}
        </div>
      ) : null}

      {/* Search + Category Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#5B6B60] dark:text-[#9BB0A2] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search expenses or payers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#1E3429] bg-[#FFFFFF] dark:bg-[#122019] text-sm text-[#18291F] dark:text-[#F4F1EA] focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFECE3] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] overflow-x-auto">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[36px] px-3 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              categoryFilter === 'all'
                ? 'bg-[#FFFFFF] dark:bg-[#1E3429] text-[#18291F] dark:text-[#F4F1EA] shadow-xs'
                : 'text-[#5B6B60] dark:text-[#9BB0A2]'
            }`}
          >
            All
          </button>
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`min-h-[36px] px-3 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                categoryFilter === c.id
                  ? 'bg-[#FFFFFF] dark:bg-[#1E3429] text-[#18291F] dark:text-[#F4F1EA] shadow-xs'
                  : 'text-[#5B6B60] dark:text-[#9BB0A2]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Expense List */}
      {filteredExpenses.length === 0 ? (
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-8 text-center space-y-4">
          <Receipt className="w-8 h-8 text-[#5B6B60] dark:text-[#9BB0A2] mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display font-semibold text-base text-[#18291F] dark:text-[#F4F1EA]">
              {expenses.length === 0
                ? 'No expenses recorded yet'
                : 'No matching expenses'}
            </h3>
            <p className="text-sm text-[#5B6B60] dark:text-[#9BB0A2]">
              {expenses.length === 0
                ? 'Add your first booking, meal, or ticket in a few taps.'
                : 'Try clearing your search or category filter.'}
            </p>
          </div>
          {!trip.isClosed && expenses.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setSheetOpen(true);
              }}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add first expense
            </button>
          ) : null}
        </div>
      ) : (
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl divide-y divide-[#EFECE3] dark:divide-[#1E3429] shadow-xs">
          {filteredExpenses.map((exp) => {
            const payer = memberMap.get(exp.payerMemberId);
            const catLabel =
              EXPENSE_CATEGORIES.find((c) => c.id === exp.category)?.label ??
              exp.category;
            const manualNames = exp.manuallyIncludedIds
              .map((id) => memberMap.get(id)?.displayName || id)
              .join(', ');

            return (
              <div
                key={exp.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                    <span>{catLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {exp.isPreTrip ? 'Pre-trip' : exp.date}
                    </span>
                    {exp.isFixedCost ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#2E6245] dark:text-[#66B987] font-medium">
                          Fixed Cost
                        </span>
                      </>
                    ) : null}
                    {exp.manuallyIncludedIds.length > 0 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          manually included ({manualNames})
                        </span>
                      </>
                    ) : null}
                  </div>

                  <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA] truncate">
                    {exp.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-[#47594D] dark:text-[#B5C6BA]">
                    Paid by{' '}
                    <span className="font-medium text-[#18291F] dark:text-[#F4F1EA]">
                      {payer?.displayName || 'Traveler'}
                    </span>{' '}
                    · Split {exp.splitMode} among {exp.participantIds.length}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="font-mono-tabular text-base sm:text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                    {formatMinor(exp.amountMinor, trip.currency)}
                  </span>

                  {!trip.isClosed ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExpense(exp);
                          setSheetOpen(true);
                        }}
                        aria-label={`Edit ${exp.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === exp.id}
                        onClick={() => void handleDelete(exp)}
                        aria-label={`Delete ${exp.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:text-[#C2412D] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ExpenseSheet
        open={sheetOpen}
        trip={trip}
        members={members}
        currentMemberId={currentMemberId}
        currentUid={currentUid}
        isAdmin={isAdmin}
        editingExpense={editingExpense}
        onClose={() => {
          setSheetOpen(false);
          setEditingExpense(null);
        }}
        onConflict={(msg) => setConflictMsg(msg)}
      />
    </div>
  );
}
