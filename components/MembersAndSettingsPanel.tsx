'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Edit3,
  Settings,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CURRENCIES, memberHasExpenses } from '@/lib/money';
import {
  addTripMember,
  deleteTripMember,
  updateTripMember,
  updateTripSettings,
} from '@/lib/trip-service';
import { VersionConflictError } from '@/lib/firestore-errors';
import type {
  CurrencyCode,
  MemberRole,
  Trip,
  TripExpense,
  TripMember,
} from '@/lib/types';

interface MembersAndSettingsPanelProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  currentUid: string;
  isAdmin: boolean;
}

export function MembersAndSettingsPanel({
  trip,
  members,
  expenses,
  currentUid,
  isAdmin,
}: MembersAndSettingsPanelProps) {
  const [copied, setCopied] = useState(false);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Add/Edit Member Modal
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TripMember | null>(null);
  const [mName, setMName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mRole, setMRole] = useState<MemberRole>('member');
  const [mJoinedAt, setMJoinedAt] = useState(trip.startDate);
  const [mLeftAt, setMLeftAt] = useState('');

  // Trip Settings Modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sName, setSName] = useState(trip.name);
  const [sOrigin, setSOrigin] = useState(trip.origin);
  const [sDestination, setSDestination] = useState(trip.destination);
  const [sStartDate, setSStartDate] = useState(trip.startDate);
  const [sEndDate, setSEndDate] = useState(trip.endDate);
  const [sCurrency, setSCurrency] = useState<CurrencyCode>(trip.currency);
  const [sTimezone, setSTimezone] = useState(trip.timezone);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/join/${trip.joinCode}`
      : `/join/${trip.joinCode}`;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const openAddMember = () => {
    setEditingMember(null);
    setMName('');
    setMEmail('');
    setMRole('member');
    setMJoinedAt(trip.startDate);
    setMLeftAt('');
    setErrorMsg(null);
    setMemberModalOpen(true);
  };

  const openEditMember = (m: TripMember) => {
    setEditingMember(m);
    setMName(m.displayName);
    setMEmail(m.email ?? '');
    setMRole(m.role);
    setMJoinedAt(m.joinedAt);
    setMLeftAt(m.leftAt ?? '');
    setErrorMsg(null);
    setMemberModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || trip.isClosed || busy) return;
    if (!mName.trim()) {
      setErrorMsg('Display name is required.');
      return;
    }
    if (mLeftAt && mLeftAt < mJoinedAt) {
      setErrorMsg('Leave date cannot be earlier than join date.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setConflictMsg(null);
    try {
      if (editingMember) {
        await updateTripMember(trip.id, editingMember.id, editingMember.version, {
          displayName: mName,
          role: mRole,
          joinedAt: mJoinedAt,
          leftAt: mLeftAt || null,
        });
      } else {
        await addTripMember(trip.id, {
          displayName: mName,
          email: mEmail || undefined,
          role: mRole,
          joinedAt: mJoinedAt,
        });
      }
      setMemberModalOpen(false);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
        setMemberModalOpen(false);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to save member.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMember = async (m: TripMember) => {
    if (!isAdmin || trip.isClosed || busy) return;
    setBusy(true);
    setErrorMsg(null);
    setConflictMsg(null);
    try {
      await deleteTripMember(trip.id, m, expenses);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to remove member.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const openSettings = () => {
    setSName(trip.name);
    setSOrigin(trip.origin);
    setSDestination(trip.destination);
    setSStartDate(trip.startDate);
    setSEndDate(trip.endDate);
    setSCurrency(trip.currency);
    setSTimezone(trip.timezone);
    setErrorMsg(null);
    setSettingsOpen(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || trip.isClosed || busy) return;
    if (sEndDate < sStartDate) {
      setErrorMsg('End date cannot precede start date.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setConflictMsg(null);
    try {
      await updateTripSettings(trip.id, trip.version, {
        name: sName,
        origin: sOrigin,
        destination: sDestination,
        startDate: sStartDate,
        endDate: sEndDate,
        currency: sCurrency,
        timezone: sTimezone,
      });
      setSettingsOpen(false);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
        setSettingsOpen(false);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to update trip settings.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {conflictMsg ? (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {conflictMsg}
          </span>
          <button
            type="button"
            onClick={() => setConflictMsg(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {errorMsg && !memberModalOpen && !settingsOpen ? (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-[#C2412D] dark:text-[#FB7185]">
          {errorMsg}
        </div>
      ) : null}

      {/* Invite & Settings Card */}
      <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
              Invite &amp; Trip Info
            </h3>
            <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
              {trip.isClosed
                ? 'Trip is closed — invites are disabled'
                : 'Share join code or invite link with travelers'}
            </p>
          </div>
          {isAdmin && !trip.isClosed ? (
            <button
              type="button"
              onClick={openSettings}
              className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-full border border-[#DFD9C9] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:bg-[#EFECE3] dark:hover:bg-[#162920] transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7F5EF] dark:bg-[#0B1410] border border-[#E4DFD3] dark:border-[#1E3429]">
          <div className="min-w-0">
            <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
              Join code
            </p>
            <p className="font-mono-tabular text-base font-bold tracking-wider text-[#18291F] dark:text-[#F4F1EA]">
              {trip.joinCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="min-h-[44px] px-4 inline-flex items-center gap-1.5 text-xs font-medium rounded-full bg-[#FFFFFF] dark:bg-[#122019] border border-[#DFD9C9] dark:border-[#243D30] text-[#18291F] dark:text-[#F4F1EA] hover:border-[#2E6245] dark:hover:border-[#66B987] shrink-0 transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#1F6E43] dark:text-[#52B788]" />
                Copied link
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy link
              </>
            )}
          </button>
        </div>
      </div>

      {/* Members List */}
      <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
              Travelers ({members.length})
            </h3>
            <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
              Join &amp; leave dates control default expense splits
            </p>
          </div>
          {isAdmin && !trip.isClosed ? (
            <button
              type="button"
              onClick={openAddMember}
              className="min-h-[44px] px-4 inline-flex items-center gap-1.5 text-xs font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add
            </button>
          ) : null}
        </div>

        <div className="divide-y divide-[#EFECE3] dark:divide-[#1E3429]">
          {members.map((m) => {
            const hasExp = memberHasExpenses(m.id, expenses);
            const isSelf = m.uid === currentUid;
            return (
              <div
                key={m.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#18291F] dark:text-[#F4F1EA] truncate">
                    {m.displayName}
                    {isSelf ? (
                      <span className="ml-1.5 text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                        (you)
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                    <span className="capitalize">{m.role}</span> · Joined{' '}
                    {m.joinedAt}
                    {m.leftAt ? ` · Left ${m.leftAt}` : ''}
                  </p>
                </div>

                {isAdmin && !trip.isClosed ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditMember(m)}
                      aria-label={`Edit ${m.displayName}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={hasExp || isSelf || busy}
                      title={
                        isSelf
                          ? 'You cannot delete yourself'
                          : hasExp
                          ? 'Cannot delete a member who has expenses'
                          : `Delete ${m.displayName}`
                      }
                      onClick={() => void handleDeleteMember(m)}
                      aria-label={`Delete ${m.displayName}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:text-[#C2412D] hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Member Modal */}
      <AnimatePresence>
        {memberModalOpen ? (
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
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                  {editingMember ? `Edit ${editingMember.displayName}` : 'Add traveler'}
                </h3>
                <button
                  type="button"
                  onClick={() => setMemberModalOpen(false)}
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

              <form onSubmit={handleSaveMember} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                  />
                </div>

                {!editingMember ? (
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Email (optional)
                    </label>
                    <input
                      type="email"
                      maxLength={160}
                      value={mEmail}
                      onChange={(e) => setMEmail(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                    Role
                  </label>
                  <select
                    value={mRole}
                    disabled={editingMember?.uid === currentUid}
                    onChange={(e) => setMRole(e.target.value as MemberRole)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA] disabled:opacity-60"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Joined date
                    </label>
                    <input
                      type="date"
                      required
                      value={mJoinedAt}
                      onChange={(e) => setMJoinedAt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  {editingMember ? (
                    <div>
                      <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                        Left date
                      </label>
                      <input
                        type="date"
                        min={mJoinedAt}
                        value={mLeftAt}
                        onChange={(e) => setMLeftAt(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]"
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMemberModalOpen(false)}
                    className="min-h-[44px] px-4 text-sm font-medium rounded-full text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
                  >
                    {busy ? 'Saving...' : 'Save member'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {settingsOpen ? (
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
              className="w-full sm:max-w-lg bg-[#FFFFFF] dark:bg-[#122019] rounded-t-3xl sm:rounded-3xl border border-[#E4DFD3] dark:border-[#1E3429] p-6 max-h-[90vh] overflow-y-auto space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#18291F] dark:text-[#F4F1EA]">
                  Trip settings
                </h3>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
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

              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                    Trip name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Origin
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={sOrigin}
                      onChange={(e) => setSOrigin(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Destination
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={sDestination}
                      onChange={(e) => setSDestination(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Start date
                    </label>
                    <input
                      type="date"
                      required
                      value={sStartDate}
                      onChange={(e) => setSStartDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      End date
                    </label>
                    <input
                      type="date"
                      required
                      min={sStartDate}
                      value={sEndDate}
                      onChange={(e) => setSEndDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Currency
                    </label>
                    <select
                      value={sCurrency}
                      onChange={(e) => setSCurrency(e.target.value as CurrencyCode)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1">
                      Timezone
                    </label>
                    <select
                      value={sTimezone}
                      onChange={(e) => setSTimezone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-sm text-[#18291F] dark:text-[#F4F1EA]"
                    >
                      <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                      <option value="UTC">UTC</option>
                      <option value="Europe/London">Europe/London</option>
                      <option value="Europe/Berlin">Europe/Berlin</option>
                      <option value="America/New_York">America/New_York</option>
                      <option value="America/Los_Angeles">America/Los_Angeles</option>
                      <option value="Asia/Singapore">Asia/Singapore</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="min-h-[44px] px-4 text-sm font-medium rounded-full text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
                  >
                    {busy ? 'Saving...' : 'Save settings'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
