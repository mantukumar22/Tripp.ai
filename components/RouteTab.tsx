'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Edit3,
  Footprints,
  MapPin,
  Plane,
  Plus,
  Train,
  Trash2,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { reconcileRouteLegs, sortStopsByOrderKey } from '@/lib/route-logic';
import {
  addRouteStop,
  deleteRouteStop,
  reorderRouteStop,
  updateRouteStop,
  upsertLegMode,
} from '@/lib/trip-service';
import { VersionConflictError } from '@/lib/firestore-errors';
import type { TransportMode, Trip, TripLeg, TripStop } from '@/lib/types';

export const TRANSPORT_MODES: Array<{
  id: TransportMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'car', label: 'Car / Cab', Icon: Car },
  { id: 'bus', label: 'Bus', Icon: Bus },
  { id: 'train', label: 'Train', Icon: Train },
  { id: 'flight', label: 'Flight', Icon: Plane },
  { id: 'bike', label: 'Bike', Icon: Bike },
  { id: 'walking', label: 'Walking', Icon: Footprints },
];

function formatDuration(minutes?: number | null): string | null {
  if (minutes === null || minutes === undefined || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function formatDateTimeShort(val?: string | null): string {
  if (!val) return '—';
  return val.replace('T', ' ');
}

interface RouteTabProps {
  trip: Trip;
  stops: TripStop[];
  legs: TripLeg[];
}

export function RouteTab({ trip, stops, legs }: RouteTabProps) {
  const orderedStops = useMemo(() => sortStopsByOrderKey(stops), [stops]);
  const { pairs, missingModePairs } = useMemo(
    () => reconcileRouteLegs(orderedStops, legs),
    [orderedStops, legs]
  );

  const [editingStop, setEditingStop] = useState<TripStop | null>(null);
  const [insertBounds, setInsertBounds] = useState<{
    prevOrderKey: string | null;
    nextOrderKey: string | null;
    label: string;
  } | null>(null);

  const [name, setName] = useState('');
  const [arrivalAt, setArrivalAt] = useState('');
  const [departureAt, setDepartureAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [notes, setNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [legBusyId, setLegBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [editingLegId, setEditingLegId] = useState<string | null>(null);

  const isClosed = trip.isClosed;

  const openInsertModal = (
    prevOrderKey: string | null,
    nextOrderKey: string | null,
    label: string
  ) => {
    setEditingStop(null);
    setInsertBounds({ prevOrderKey, nextOrderKey, label });
    setName('');
    setArrivalAt('');
    setDepartureAt('');
    setDurationMinutes('');
    setNotes('');
    setErrorMsg(null);
  };

  const openEditModal = (stop: TripStop) => {
    setInsertBounds(null);
    setEditingStop(stop);
    setName(stop.name);
    setArrivalAt(stop.arrivalAt ?? '');
    setDepartureAt(stop.departureAt ?? '');
    setDurationMinutes(
      stop.durationMinutes !== null && stop.durationMinutes !== undefined
        ? String(stop.durationMinutes)
        : ''
    );
    setNotes(stop.notes ?? '');
    setErrorMsg(null);
  };

  const closeModal = () => {
    setEditingStop(null);
    setInsertBounds(null);
    setErrorMsg(null);
  };

  const handleSaveStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosed || busy) return;
    if (!name.trim()) {
      setErrorMsg('Stop name is required.');
      return;
    }

    const parsedDuration = durationMinutes.trim()
      ? Number.parseInt(durationMinutes.trim(), 10)
      : null;
    if (
      parsedDuration !== null &&
      (!Number.isInteger(parsedDuration) || parsedDuration < 0)
    ) {
      setErrorMsg('Duration must be a positive number of minutes.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setConflictMsg(null);

    try {
      if (editingStop) {
        await updateRouteStop(trip.id, editingStop.id, editingStop.version, {
          name,
          arrivalAt: arrivalAt || null,
          departureAt: departureAt || null,
          durationMinutes: parsedDuration,
          notes: notes || null,
        });
      } else if (insertBounds) {
        await addRouteStop(trip.id, {
          prevOrderKey: insertBounds.prevOrderKey,
          nextOrderKey: insertBounds.nextOrderKey,
          name,
          arrivalAt: arrivalAt || null,
          departureAt: departureAt || null,
          durationMinutes: parsedDuration,
          notes: notes || null,
        });
      }
      closeModal();
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
        closeModal();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not save stop.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReorder = async (index: number, direction: 'up' | 'down') => {
    if (isClosed || busy) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= orderedStops.length) return;

    const movingStop = orderedStops[index];
    let prevKey: string | null = null;
    let nextKey: string | null = null;

    if (direction === 'up') {
      prevKey = targetIdx > 0 ? orderedStops[targetIdx - 1].orderKey : null;
      nextKey = orderedStops[targetIdx].orderKey;
    } else {
      prevKey = orderedStops[targetIdx].orderKey;
      nextKey =
        targetIdx + 1 < orderedStops.length
          ? orderedStops[targetIdx + 1].orderKey
          : null;
    }

    setBusy(true);
    setConflictMsg(null);
    setErrorMsg(null);
    try {
      await reorderRouteStop(trip.id, movingStop, prevKey, nextKey);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to reorder stop.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStop = async (stop: TripStop) => {
    if (isClosed || busy) return;
    setBusy(true);
    setConflictMsg(null);
    setErrorMsg(null);
    try {
      await deleteRouteStop(trip.id, stop);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to delete stop.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSelectLegMode = async (
    legId: string,
    fromStopId: string,
    toStopId: string,
    mode: TransportMode,
    existingLeg: TripLeg | null
  ) => {
    if (isClosed || legBusyId) return;
    setLegBusyId(legId);
    setConflictMsg(null);
    setErrorMsg(null);
    try {
      await upsertLegMode(trip.id, fromStopId, toStopId, mode, existingLeg);
      setEditingLegId(null);
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflictMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to save leg mode.'
        );
      }
    } finally {
      setLegBusyId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Main Route Timeline */}
      <div className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#18291F] dark:text-[#F4F1EA]">
              Route &amp;{' '}
              <span className="font-serif-italic font-normal text-[#2E6245] dark:text-[#66B987]">
                Transport Legs
              </span>
            </h2>
            <p className="text-sm text-[#5B6B60] dark:text-[#9BB0A2]">
              {orderedStops.length} stops · {Math.max(0, orderedStops.length - 1)} legs
            </p>
          </div>
          {!isClosed ? (
            <button
              type="button"
              onClick={() =>
                openInsertModal(
                  orderedStops.length > 0
                    ? orderedStops[orderedStops.length - 1].orderKey
                    : null,
                  null,
                  'Add stop at end'
                )
              }
              className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add stop
            </button>
          ) : null}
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

        {missingModePairs.length > 0 ? (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-medium">
                {missingModePairs.length} new route{' '}
                {missingModePairs.length === 1 ? 'leg needs' : 'legs need'} a
                transport mode
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                Unchanged legs kept their previous modes. Pick how you&apos;re
                traveling on the highlighted legs below.
              </p>
            </div>
          </div>
        ) : null}

        {orderedStops.length === 0 ? (
          <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-8 text-center space-y-4">
            <MapPin className="w-8 h-8 text-[#5B6B60] dark:text-[#9BB0A2] mx-auto" />
            <div className="space-y-1">
              <h3 className="font-display font-semibold text-base text-[#18291F] dark:text-[#F4F1EA]">
                No stops added yet
              </h3>
              <p className="text-sm text-[#5B6B60] dark:text-[#9BB0A2]">
                Add your origin, stops, and destination to build the route.
              </p>
            </div>
            {!isClosed ? (
              <button
                type="button"
                onClick={() => openInsertModal(null, null, 'Add first stop')}
                className="min-h-[44px] px-5 inline-flex items-center gap-2 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add first stop
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            {!isClosed ? (
              <button
                type="button"
                onClick={() =>
                  openInsertModal(
                    null,
                    orderedStops[0].orderKey,
                    `Insert before ${orderedStops[0].name}`
                  )
                }
                className="w-full min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-medium text-[#5B6B60] dark:text-[#9BB0A2] hover:text-[#1D3A2A] dark:hover:text-[#66B987] border border-dashed border-[#D4CEC0] dark:border-[#243D30] hover:border-[#2E6245] dark:hover:border-[#66B987] rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Insert new origin / stop before {orderedStops[0].name}
              </button>
            ) : null}

            {orderedStops.map((stop, idx) => {
              const roleLabel =
                idx === 0
                  ? 'Origin'
                  : idx === orderedStops.length - 1
                  ? 'Destination'
                  : `Stop ${idx}`;
              const pairAfter = idx < pairs.length ? pairs[idx] : null;
              const durationStr = formatDuration(stop.durationMinutes);

              return (
                <React.Fragment key={stop.id}>
                  {/* Stop Card */}
                  <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#2E6245] dark:text-[#66B987]">
                          {roleLabel}
                          {durationStr ? ` · Stay ${durationStr}` : ''}
                        </p>
                        <h3 className="font-display font-bold text-lg text-[#18291F] dark:text-[#F4F1EA] truncate">
                          {stop.name}
                        </h3>
                      </div>

                      {!isClosed ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0 || busy}
                            onClick={() => void handleReorder(idx, 'up')}
                            aria-label={`Move ${stop.name} up`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920] disabled:opacity-30"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedStops.length - 1 || busy}
                            onClick={() => void handleReorder(idx, 'down')}
                            aria-label={`Move ${stop.name} down`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920] disabled:opacity-30"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(stop)}
                            aria-label={`Edit ${stop.name}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteStop(stop)}
                            aria-label={`Delete ${stop.name}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6B60] dark:text-[#9BB0A2] hover:text-[#C2412D] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5B6B60] dark:text-[#9BB0A2] font-mono-tabular">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Arr: {formatDateTimeShort(stop.arrivalAt)}
                      </span>
                      <span>Dep: {formatDateTimeShort(stop.departureAt)}</span>
                    </div>

                    {stop.notes ? (
                      <p className="text-sm text-[#47594D] dark:text-[#B5C6BA] leading-relaxed">
                        {stop.notes}
                      </p>
                    ) : null}
                  </div>

                  {/* Connecting Leg Card + Insert Between */}
                  {pairAfter ? (
                    <div className="pl-4 sm:pl-6 py-1 space-y-2">
                      <div
                        className={`rounded-xl p-3 border ${
                          !pairAfter.leg
                            ? 'bg-amber-50/85 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800'
                            : 'bg-[#EFECE3]/80 dark:bg-[#0F1B15] border-[#DFD9C9] dark:border-[#1E3429]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm">
                            {(() => {
                              const modeInfo = TRANSPORT_MODES.find(
                                (m) => m.id === pairAfter.leg?.mode
                              );
                              if (!modeInfo) {
                                return (
                                  <span className="font-medium text-amber-800 dark:text-amber-200">
                                    Select mode: {pairAfter.fromStop.name} →{' '}
                                    {pairAfter.toStop.name}
                                  </span>
                                );
                              }
                              const Icon = modeInfo.Icon;
                              return (
                                <>
                                  <Icon className="w-4 h-4 text-[#2E6245] dark:text-[#66B987]" />
                                  <span className="font-semibold text-[#18291F] dark:text-[#F4F1EA]">
                                    {modeInfo.label}
                                  </span>
                                  <span className="text-xs text-[#5B6B60] dark:text-[#9BB0A2]">
                                    · {pairAfter.fromStop.name} →{' '}
                                    {pairAfter.toStop.name}
                                  </span>
                                </>
                              );
                            })()}
                          </div>

                          <div className="flex items-center gap-2">
                            {!isClosed && pairAfter.leg ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingLegId(
                                    editingLegId === pairAfter.legId
                                      ? null
                                      : pairAfter.legId
                                  )
                                }
                                className="min-h-[44px] px-2.5 text-xs font-medium text-[#2E6245] dark:text-[#66B987] hover:underline"
                              >
                                {editingLegId === pairAfter.legId
                                  ? 'Done'
                                  : 'Change mode'}
                              </button>
                            ) : null}

                            {!isClosed ? (
                              <button
                                type="button"
                                onClick={() =>
                                  openInsertModal(
                                    pairAfter.fromStop.orderKey,
                                    pairAfter.toStop.orderKey,
                                    `Insert between ${pairAfter.fromStop.name} & ${pairAfter.toStop.name}`
                                  )
                                }
                                className="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#47594D] dark:text-[#B5C6BA] hover:text-[#1D3A2A] dark:hover:text-[#66B987]"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Insert stop
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {(!pairAfter.leg || editingLegId === pairAfter.legId) &&
                        !isClosed ? (
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-3">
                            {TRANSPORT_MODES.map((m) => {
                              const Icon = m.Icon;
                              const active = pairAfter.leg?.mode === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  disabled={legBusyId === pairAfter.legId}
                                  onClick={() =>
                                    void handleSelectLegMode(
                                      pairAfter.legId,
                                      pairAfter.fromStop.id,
                                      pairAfter.toStop.id,
                                      m.id,
                                      pairAfter.leg
                                    )
                                  }
                                  className={`min-h-[44px] px-2 flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium border transition-colors ${
                                    active
                                      ? 'bg-[#1D3A2A] border-[#1D3A2A] dark:bg-[#4D9B6E] dark:border-[#4D9B6E] text-white dark:text-[#08120C]'
                                      : 'bg-[#FFFFFF] dark:bg-[#122019] border-[#E4DFD3] dark:border-[#243D30] text-[#3E5245] dark:text-[#D8E6DD] hover:border-[#2E6245] dark:hover:border-[#66B987]'
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                  <span className="truncate max-w-full">
                                    {m.label.split(' ')[0]}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Route Overview Sidebar */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-[#FFFFFF] dark:bg-[#122019] border border-[#E4DFD3] dark:border-[#1E3429] rounded-2xl p-5 space-y-4 shadow-xs">
          <h3 className="font-display font-bold text-base text-[#18291F] dark:text-[#F4F1EA]">
            Trip Schedule Overview
          </h3>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-[#5B6B60] dark:text-[#9BB0A2]">Dates</dt>
              <dd className="font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]">
                {trip.startDate} → {trip.endDate}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#5B6B60] dark:text-[#9BB0A2]">Timezone</dt>
              <dd className="text-[#18291F] dark:text-[#F4F1EA]">{trip.timezone}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#5B6B60] dark:text-[#9BB0A2]">Total stay logged</dt>
              <dd className="font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]">
                {formatDuration(
                  orderedStops.reduce(
                    (acc, s) => acc + (s.durationMinutes ?? 0),
                    0
                  )
                ) || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#5B6B60] dark:text-[#9BB0A2]">Modes configured</dt>
              <dd className="font-mono-tabular text-[#18291F] dark:text-[#F4F1EA]">
                {pairs.length - missingModePairs.length} / {pairs.length}
              </dd>
            </div>
          </dl>
        </div>
      </aside>

      {/* Stop Add / Edit Sheet */}
      <AnimatePresence>
        {editingStop || insertBounds ? (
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
                  {editingStop ? `Edit ${editingStop.name}` : insertBounds?.label}
                </h3>
                <button
                  type="button"
                  onClick={closeModal}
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

              <form onSubmit={handleSaveStop} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                    Stop / city name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. Jaipur"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Arrival
                    </label>
                    <input
                      type="datetime-local"
                      value={arrivalAt}
                      onChange={(e) => setArrivalAt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                      Departure
                    </label>
                    <input
                      type="datetime-local"
                      value={departureAt}
                      onChange={(e) => setDepartureAt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                    Duration of stay (minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={525600}
                    placeholder="e.g. 240"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#3E5245] dark:text-[#C5D5CA] mb-1.5">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    placeholder="Station details, hotel check-in, meetup point..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full p-3.5 rounded-xl border border-[#DFD9C9] dark:border-[#243D30] bg-[#F7F5EF] dark:bg-[#0B1410] text-[#18291F] dark:text-[#F4F1EA] text-sm focus:outline-none focus:ring-2 focus:ring-[#2E6245] dark:focus:ring-[#66B987]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="min-h-[44px] px-4 text-sm font-medium rounded-full text-[#47594D] dark:text-[#B5C6BA] hover:bg-[#EFECE3] dark:hover:bg-[#162920]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-5 text-sm font-semibold rounded-full bg-[#1D3A2A] hover:bg-[#14291D] dark:bg-[#4D9B6E] dark:hover:bg-[#3E855C] text-white dark:text-[#08120C] disabled:opacity-60 transition-colors"
                  >
                    {busy ? 'Saving...' : 'Save stop'}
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
