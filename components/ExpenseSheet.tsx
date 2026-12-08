'use client';

import React, { useMemo, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CURRENCIES,
  computeEqualSplit,
  evaluateParticipantInclusions,
  formatMinor,
  getCalendarDateInTimeZone,
  getDefaultParticipantIds,
  getEffectiveExpenseDate,
  isMemberEligibleOnDate,
  minorToInputString,
  parseMajorToMinor,
  validateExactSplit,
} from '@/lib/money';
import { saveTripExpense } from '@/lib/trip-service';
import { VersionConflictError } from '@/lib/firestore-errors';
import type {
  ExpenseCategory,
  SplitMode,
  Trip,
  TripExpense,
  TripMember,
} from '@/lib/types';

export const EXPENSE_CATEGORIES: Array<{ id: ExpenseCategory; label: string }> = [
  { id: 'stay', label: 'Stay' },
  { id: 'food', label: 'Food' },
  { id: 'transport', label: 'Transport' },
  { id: 'activities', label: 'Activities' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'other', label: 'Other' },
];

interface ExpenseSheetProps {
  open: boolean;
  trip: Trip;
  members: TripMember[];
  currentMemberId: string | null;
  currentUid: string;
  isAdmin: boolean;
  editingExpense: TripExpense | null;
  onClose: () => void;
  onConflict: (msg: string) => void;
}

export function ExpenseSheet(props: ExpenseSheetProps) {
  return (
    <AnimatePresence>
      {props.open ? (
        <ExpenseSheetInner
          key={props.editingExpense?.id ?? 'new'}
          {...props}
        />
      ) : null}
    </AnimatePresence>
  );
}

function ExpenseSheetInner({
  trip,
  members,
  currentMemberId,
  currentUid,
  isAdmin,
  editingExpense,
  onClose,
  onConflict,
}: ExpenseSheetProps) {
  const defaultDate = useMemo(() => {
    const today = getCalendarDateInTimeZone(new Date(), trip.timezone);
    if (today < trip.startDate) return trip.startDate;
    if (today > trip.endDate) return trip.endDate;
    return today;
  }, [trip.timezone, trip.startDate, trip.endDate]);

  const initialParticipants = useMemo(() => {
    if (editingExpense) return editingExpense.participantIds;
    const eff = getEffectiveExpenseDate(defaultDate, false, trip.startDate);
    return getDefaultParticipantIds(members, eff);
  }, [editingExpense, defaultDate, trip.startDate, members]);

  const initialExactInputs = useMemo(() => {
    if (!editingExpense) return {};
    const out: Record<string, string> = {};
    for (const [mid, val] of Object.entries(editingExpense.sharesMinor)) {
      out[mid] = minorToInputString(val);
    }
    return out;
  }, [editingExpense]);

  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [amountInput, setAmountInput] = useState(
    editingExpense ? minorToInputString(editingExpense.amountMinor) : ''
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    editingExpense?.category ?? 'food'
  );
  const [date, setDate] = useState(editingExpense?.date ?? defaultDate);
  const [isPreTrip, setIsPreTrip] = useState(editingExpense?.isPreTrip ?? false);
  const [isFixedCost, setIsFixedCost] = useState(
    editingExpense?.isFixedCost ?? false
  );
  const [payerMemberId, setPayerMemberId] = useState(
    editingExpense?.payerMemberId ?? currentMemberId ?? members[0]?.id ?? ''
  );
  const [splitMode, setSplitMode] = useState<SplitMode>(
    editingExpense?.splitMode ?? 'equal'
  );
  const [participantIds, setParticipantIds] =
    useState<string[]>(initialParticipants);
  const [exactInputs, setExactInputs] =
    useState<Record<string, string>>(initialExactInputs);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveDate = getEffectiveExpenseDate(date, isPreTrip, trip.startDate);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (!editingExpense) {
      const eff = getEffectiveExpenseDate(nextDate, isPreTrip, trip.startDate);
      setParticipantIds(getDefaultParticipantIds(members, eff));
    }
  };

  const handlePreTripToggle = (checked: boolean) => {
    setIsPreTrip(checked);
    setIsFixedCost(checked ? true : isFixedCost);
    if (!editingExpense) {
      const eff = getEffectiveExpenseDate(date, checked, trip.startDate);
      setParticipantIds(getDefaultParticipantIds(members, eff));
    }
  };

  const amountMinor = useMemo(
    () => parseMajorToMinor(amountInput),
    [amountInput]
  );

  const exactSharesMinor = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of participantIds) {
      const parsed = parseMajorToMinor(exactInputs[id] || '0');
      out[id] = parsed ?? -1;
    }
    return out;
  }, [participantIds, exactInputs]);

  const equalSharesPreview = useMemo(() => {
    if (!amountMinor || amountMinor <= 0 || participantIds.length === 0) {
      return {};
    }
    return computeEqualSplit(amountMinor, participantIds);
  }, [amountMinor, participantIds]);

  const exactValidation = useMemo(() => {
    if (splitMode !== 'exact' || !amountMinor || amountMinor <= 0) {
      return null;
    }
    return validateExactSplit(amountMinor, exactSharesMinor, participantIds);
  }, [splitMode, amountMinor, exactSharesMinor, participantIds]);

  const inclusionEval = useMemo(
    () =>
      evaluateParticipantInclusions(
        members,
        participantIds,
        effectiveDate,
        isAdmin
      ),
    [members, participantIds, effectiveDate, isAdmin]
  );

  const toggleParticipant = (member: TripMember) => {
    const eligible = isMemberEligibleOnDate(member, effectiveDate);
    if (!eligible && !isAdmin) return;
    setParticipantIds((prev) =>
      prev.includes(member.id)
        ? prev.filter((id) => id !== member.id)
        : [...prev, member.id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || trip.isClosed) return;

    if (!title.trim()) {
      setErrorMsg('Please enter an expense title.');
      return;
    }
    if (!amountMinor || amountMinor <= 0) {
      setErrorMsg('Enter a valid amount greater than 0.');
      return;
    }
    if (!payerMemberId) {
      setErrorMsg('Select who paid.');
      return;
    }
    if (participantIds.length === 0) {
      setErrorMsg('Select at least one participant.');
      return;
    }
    if (!inclusionEval.valid) {
      setErrorMsg(
        'Only an Admin can manually include members outside their join/leave dates.'
      );
      return;
    }
    if (splitMode === 'exact' && exactValidation && !exactValidation.valid) {
      setErrorMsg(exactValidation.error || 'Exact split must equal the total.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await saveTripExpense(
        trip,
        members,
        isAdmin,
        currentUid,
        {
          title,
          amountMinor,
          category,
          date,
          isFixedCost,
          isPreTrip,
          payerMemberId,
          splitMode,
          participantIds,
          sharesMinor:
            splitMode === 'equal' ? equalSharesPreview : exactSharesMinor,
        },
        editingExpense
      );
      onClose();
    } catch (err) {
      if (err instanceof VersionConflictError) {
        onConflict(err.message);
        onClose();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to save expense.'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const currencyMeta = CURRENCIES[trip.currency];

  return (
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
        className="w-full sm:max-w-xl bg-[#FFFFFF] dark:bg-[#122019] rounded-t-3xl sm:rounded-3xl border border-[#E4DFD3] dark:border-[#1E3429] p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
            {editingExpense ? 'Edit expense' : 'Add expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185]">
            {errorMsg}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] mb-1">
                Amount ({trip.currency})
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                  {currencyMeta.symbol}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0.00"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full min-h-[48px] pl-8 pr-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-lg font-mono-tabular font-semibold focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                />
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] mb-1">
                Description
              </label>
              <input
                type="text"
                required
                maxLength={160}
                placeholder="Dinner, train tickets, hotel..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] mb-1.5">
              Category
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {EXPENSE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`min-h-[44px] px-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap ${
                    category === c.id
                      ? 'bg-[#1D3A2A] border-[#1D3A2A] dark:bg-[#4D9B6E] dark:border-[#4D9B6E] text-white dark:text-[#08120C]'
                      : 'bg-[#F7F5EF] dark:bg-[#0B1410] border-[#DFD9C9] dark:border-[#243D30] text-[#3E5245] dark:text-[#D8E6DD] hover:border-[#2E6245] dark:hover:border-[#66B987]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] mb-1">
                {isPreTrip ? 'Booking date (Pre-trip)' : 'Expense date'}
              </label>
              <input
                type="date"
                required
                disabled={isPreTrip}
                value={isPreTrip ? trip.startDate : date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] mb-1">
                Paid by
              </label>
              <select
                value={payerMemberId}
                onChange={(e) => setPayerMemberId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer text-sm text-[#3E5245] dark:text-[#C5D5CA]">
              <input
                type="checkbox"
                checked={isPreTrip}
                onChange={(e) => handlePreTripToggle(e.target.checked)}
                className="w-4 h-4 rounded border-[#D4CEC0] accent-[#1D3A2A] dark:accent-[#66B987]"
              />
              <span>
                Pre-trip booking{' '}
                <span className="text-xs font-medium text-[#2E6245] dark:text-[#66B987]">
                  (Fixed Cost)
                </span>
              </span>
            </label>

            {!isPreTrip ? (
              <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer text-sm text-[#3E5245] dark:text-[#C5D5CA]">
                <input
                  type="checkbox"
                  checked={isFixedCost}
                  onChange={(e) => setIsFixedCost(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D4CEC0] accent-[#1D3A2A] dark:accent-[#66B987]"
                />
                <span>Up-front fixed cost</span>
              </label>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2]">
                Split between ({participantIds.length})
              </label>
              <div className="inline-flex p-1 rounded-xl bg-[#EFECE3] dark:bg-[#0B1410] border border-[#E4DFD3] dark:border-[#1E3429]">
                <button
                  type="button"
                  onClick={() => setSplitMode('equal')}
                  className={`min-h-[36px] px-3 text-xs font-medium rounded-lg transition-colors ${
                    splitMode === 'equal'
                      ? 'bg-[#FFFFFF] dark:bg-[#1E3429] text-[#18291F] dark:text-[#F4F1EA] shadow-xs'
                      : 'text-[#5B6B60] dark:text-[#9BB0A2]'
                  }`}
                >
                  Equal
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('exact')}
                  className={`min-h-[36px] px-3 text-xs font-medium rounded-lg transition-colors ${
                    splitMode === 'exact'
                      ? 'bg-[#FFFFFF] dark:bg-[#1E3429] text-[#18291F] dark:text-[#F4F1EA] shadow-xs'
                      : 'text-[#5B6B60] dark:text-[#9BB0A2]'
                  }`}
                >
                  Exact
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#EFECE3] dark:divide-[#1E3429] border border-[#E4DFD3] dark:border-[#1E3429] rounded-xl overflow-hidden">
              {members.map((m) => {
                const eligible = isMemberEligibleOnDate(m, effectiveDate);
                const selected = participantIds.includes(m.id);
                const manuallyIncluded = selected && !eligible;
                const lockedForMember = !eligible && !isAdmin;

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[52px] ${
                      lockedForMember
                        ? 'bg-[#F7F5EF] dark:bg-[#0B1410] opacity-60'
                        : 'bg-[#FFFFFF] dark:bg-[#122019]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={lockedForMember}
                      onClick={() => toggleParticipant(m)}
                      className="flex items-center gap-3 text-left flex-1 min-h-[44px] disabled:cursor-not-allowed"
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#1D3A2A] border-[#1D3A2A] dark:bg-[#4D9B6E] dark:border-[#4D9B6E] text-white dark:text-[#08120C]'
                            : 'border-[#D4CEC0] dark:border-[#2A4738]'
                        }`}
                      >
                        {selected ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : lockedForMember ? (
                          <Lock className="w-3 h-3 text-[#5B6B60] dark:text-[#9BB0A2]" />
                        ) : null}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#18291F] dark:text-[#F4F1EA] truncate">
                          {m.displayName}
                          {manuallyIncluded ? (
                            <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                              · manually included
                            </span>
                          ) : null}
                        </p>
                        {!eligible ? (
                          <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                            Outside window ({m.joinedAt}
                            {m.leftAt ? ` – ${m.leftAt}` : '+'})
                            {isAdmin ? ' · Admin override' : ''}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    {selected ? (
                      splitMode === 'equal' ? (
                        <span className="text-sm font-mono-tabular text-[#3E5245] dark:text-[#C5D5CA] shrink-0">
                          {equalSharesPreview[m.id] !== undefined
                            ? formatMinor(
                                equalSharesPreview[m.id],
                                trip.currency
                              )
                            : '—'}
                        </span>
                      ) : (
                        <div className="w-28 shrink-0">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={exactInputs[m.id] ?? ''}
                            onChange={(e) =>
                              setExactInputs((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            className="w-full min-h-[40px] px-2.5 text-right rounded-lg border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm font-mono-tabular text-[#18291F] dark:text-[#F4F1EA] focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                          />
                        </div>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>

            {splitMode === 'exact' && amountMinor && amountMinor > 0 && exactValidation ? (
              <div
                className={`flex items-center justify-between text-xs font-mono-tabular px-1 pt-1 ${
                  exactValidation.valid
                    ? 'text-[#1F6E43] dark:text-[#52B788]'
                    : 'text-[#C2412D] dark:text-[#FB7185]'
                }`}
              >
                <span>
                  Split total:{' '}
                  {formatMinor(exactValidation.sumMinor, trip.currency)} /{' '}
                  {formatMinor(amountMinor, trip.currency)}
                </span>
                <span>
                  {exactValidation.valid
                    ? 'Exact match'
                    : exactValidation.diffMinor > 0
                    ? `${formatMinor(exactValidation.diffMinor, trip.currency)} remaining`
                    : `${formatMinor(Math.abs(exactValidation.diffMinor), trip.currency)} over`}
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 text-sm font-medium rounded-full text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                (splitMode === 'exact' &&
                  Boolean(exactValidation && !exactValidation.valid))
              }
              className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-50 transition-colors"
            >
              {saving
                ? 'Saving...'
                : editingExpense
                ? 'Save changes'
                : 'Save expense'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
