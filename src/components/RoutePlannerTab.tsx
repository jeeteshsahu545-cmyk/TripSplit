import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Edit3,
  Footprints,
  Lightbulb,
  MapPin,
  Plane,
  Plus,
  Train,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { RouteStop, TravelMode, Trip } from '../types';

interface RoutePlannerTabProps {
  trip: Trip;
  stops: RouteStop[];
  onStopsUpdated: (stops: RouteStop[]) => void;
}

const TRAVEL_MODES: Array<{
  value: TravelMode;
  label: string;
  Icon: typeof Car;
}> = [
  { value: 'car_cab', label: 'Car / Cab', Icon: Car },
  { value: 'bus', label: 'Bus', Icon: Bus },
  { value: 'train', label: 'Train', Icon: Train },
  { value: 'flight', label: 'Flight', Icon: Plane },
  { value: 'bike', label: 'Bike / Two-Wheeler', Icon: Bike },
  { value: 'walking', label: 'Walking', Icon: Footprints },
];

const CURATED_STOP_TIPS: Record<string, string> = {
  jaipur: 'Must-visit: Amber Fort, Hawa Mahal, Nahargarh sunset. Local food: Dal Baati Churma & Pyaz Kachori.',
  ajmer: 'Quick stopover: Ana Sagar Lake promenade & Dargah Sharif. 30 min drive onward to Pushkar.',
  pushkar: 'Must-visit: Pushkar Lake ghats, Brahma Temple, Savitri Hill ropeway. Local food: Malpua & rooftop chai.',
  udaipur: 'Must-visit: City Palace, Lake Pichola sunset boat ride, Bagore Ki Haveli. Local food: Gatte ki Sabzi.',
  delhi: 'Origin hub: Arrive 30 mins prior at New Delhi Railway Station (NDLS) for morning train departure.',
  'new delhi': 'Departure hub: Arrive 30 mins prior for Shatabdi Express boarding at NDLS.',
  manali: 'Must-visit: Solang Valley, Old Manali cafes, Hadimba Temple. Local food: Siddu & trout.',
  goa: 'Must-visit: Fontainhas, Chapora Fort, Palolem Beach. Local food: Fish Curry & Bebinca.',
};

function getModeMeta(mode: TravelMode | null) {
  return TRAVEL_MODES.find((m) => m.value === mode) || TRAVEL_MODES[0];
}

export function RoutePlannerTab({
  trip,
  stops,
  onStopsUpdated,
}: RoutePlannerTabProps) {
  const isClosed = trip.status === 'closed';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<RouteStop | null>(null);
  const [insertIndex, setInsertIndex] = useState<number | undefined>(undefined);

  const [cityName, setCityName] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('car_cab');
  const [arrivalTime, setArrivalTime] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [stayDuration, setStayDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTips, setShowTips] = useState(false);

  function openAddModal(atIndex?: number) {
    setEditingStop(null);
    setInsertIndex(atIndex);
    setCityName('');
    setTravelMode('car_cab');
    setArrivalTime(`${trip.startDate} 10:00`);
    setDepartureTime(`${trip.startDate} 16:00`);
    setStayDuration('6 hours');
    setNotes('');
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(stop: RouteStop) {
    setEditingStop(stop);
    setInsertIndex(undefined);
    setCityName(stop.cityName);
    setTravelMode(stop.travelModeFromPrev || 'car_cab');
    setArrivalTime(stop.arrivalTime);
    setDepartureTime(stop.departureTime);
    setStayDuration(stop.stayDuration);
    setNotes(stop.notes);
    setError(null);
    setModalOpen(true);
  }

  async function handleSaveStop(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (editingStop) {
        const res = await api.updateStop(trip.id, editingStop.id, {
          cityName,
          travelModeFromPrev: editingStop.sortOrder === 0 ? null : travelMode,
          arrivalTime,
          departureTime,
          stayDuration,
          notes,
        });
        onStopsUpdated(res.stops);
      } else {
        const res = await api.addStop(trip.id, {
          cityName,
          travelModeFromPrev: travelMode,
          arrivalTime,
          departureTime,
          stayDuration,
          notes,
          insertIndex,
        });
        onStopsUpdated(res.stops);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save stop.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickModeChange(stop: RouteStop, nextMode: TravelMode) {
    setError(null);
    setBusyId(stop.id);
    try {
      const res = await api.updateStop(trip.id, stop.id, {
        travelModeFromPrev: nextMode,
      });
      onStopsUpdated(res.stops);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update travel mode.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteStop(stop: RouteStop) {
    setError(null);
    setBusyId(stop.id);
    try {
      const res = await api.deleteStop(trip.id, stop.id);
      onStopsUpdated(res.stops);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete stop.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleMoveStop(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= stops.length) return;
    const reordered = [...stops];
    const [item] = reordered.splice(index, 1);
    reordered.splice(target, 0, item);

    setError(null);
    setBusyId(item.id);
    try {
      const res = await api.reorderStops(
        trip.id,
        reordered.map((s) => s.id)
      );
      onStopsUpdated(res.stops);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder stops.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F2547]">Multi-Stop Route Planner</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {stops.length} stops · Insert intermediate stops anywhere or switch transport modes per leg.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowTips((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2547] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[#F97316]" />
            {showTips ? 'Hide Stop Tips' : 'Destination Tips'}
          </button>
          {!isClosed && (
            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Intermediate Stop
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Horizontal Route Strip Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {stops.map((stop, idx) => {
            const modeMeta = getModeMeta(stop.travelModeFromPrev);
            const ModeIcon = modeMeta.Icon;
            const isFirst = idx === 0;
            const isLast = idx === stops.length - 1;
            return (
              <div key={stop.id} className="flex items-center gap-2">
                {idx > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 px-1.5">
                    <span className="w-5 h-px bg-slate-300" aria-hidden="true" />
                    <ModeIcon className="w-3.5 h-3.5 text-[#F97316]" />
                    <span className="text-[11px] font-medium">{modeMeta.label}</span>
                    <span className="w-5 h-px bg-slate-300" aria-hidden="true" />
                  </div>
                )}
                <div
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    isFirst
                      ? 'bg-[#0F2547] text-white border-[#0F2547]'
                      : isLast
                        ? 'bg-orange-50 text-[#EA580C] border-orange-200'
                        : 'bg-slate-50 text-[#0F2547] border-slate-200'
                  }`}
                >
                  {idx + 1}. {stop.cityName}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Connected Vertical Timeline */}
      <div className="relative space-y-3 pl-4 sm:pl-6">
        <div
          className="absolute left-[11px] sm:left-[15px] top-6 bottom-6 w-0.5 bg-slate-200"
          aria-hidden="true"
        />

        {stops.map((stop, idx) => {
          const modeMeta = getModeMeta(stop.travelModeFromPrev);
          const ModeIcon = modeMeta.Icon;
          const curatedTip = CURATED_STOP_TIPS[stop.cityName.trim().toLowerCase()];
          const isFirst = idx === 0;
          const isLast = idx === stops.length - 1;

          return (
            <div key={stop.id} className="space-y-3 relative">
              {idx > 0 && (
                <div className="relative pl-6 sm:pl-7">
                  <div
                    className="absolute -left-[9px] sm:-left-[13px] top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white border border-slate-300 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    <ModeIcon className="w-3 h-3 text-[#F97316]" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <span className="font-semibold text-[#0F2547]">
                        Leg {idx}: {stops[idx - 1].cityName} → {stop.cityName}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label
                        htmlFor={`mode-select-${stop.id}`}
                        className="text-xs text-slate-500"
                      >
                        Mode
                      </label>
                      <select
                        id={`mode-select-${stop.id}`}
                        disabled={isClosed || busyId === stop.id}
                        value={stop.travelModeFromPrev || 'car_cab'}
                        onChange={(e) =>
                          void handleQuickModeChange(stop, e.target.value as TravelMode)
                        }
                        aria-label={`Travel mode from ${stops[idx - 1].cityName} to ${stop.cityName}`}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316] disabled:opacity-60"
                      >
                        {TRAVEL_MODES.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>

                      {!isClosed && (
                        <button
                          type="button"
                          onClick={() => openAddModal(idx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F2547] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                        >
                          <Plus className="w-3 h-3" />
                          Insert Stop Here
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="relative pl-6 sm:pl-7">
                <span
                  className={`absolute -left-[12px] sm:-left-[16px] top-6 w-6 h-6 rounded-full text-[11px] font-bold font-mono-num flex items-center justify-center border-2 ${
                    isFirst
                      ? 'bg-[#0F2547] text-white border-[#0F2547]'
                      : isLast
                        ? 'bg-[#F97316] text-white border-[#F97316]'
                        : 'bg-white text-[#0F2547] border-[#0F2547]'
                  }`}
                >
                  {idx + 1}
                </span>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:border-slate-300 transition-colors">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#0F2547]">
                        {stop.cityName}
                      </h3>
                      <span className="text-xs font-medium text-slate-500 capitalize">
                        · {stop.stopType}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {stop.arrivalTime && (
                        <span className="inline-flex items-center gap-1 font-mono-num">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          Arr: {stop.arrivalTime}
                        </span>
                      )}
                      {stop.departureTime && (
                        <span className="inline-flex items-center gap-1 font-mono-num">
                          Dep: {stop.departureTime}
                        </span>
                      )}
                      {stop.stayDuration && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Stay: {stop.stayDuration}
                        </span>
                      )}
                    </div>

                    {stop.notes && (
                      <p className="text-sm text-slate-600 leading-relaxed">{stop.notes}</p>
                    )}

                    {showTips && curatedTip && (
                      <p className="text-xs text-[#0F2547] bg-orange-50/70 border border-orange-200 rounded-lg px-3 py-2">
                        {curatedTip}
                      </p>
                    )}
                  </div>

                  {!isClosed && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || busyId === stop.id}
                        onClick={() => void handleMoveStop(idx, -1)}
                        aria-label={`Move ${stop.cityName} up`}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === stops.length - 1 || busyId === stop.id}
                        onClick={() => void handleMoveStop(idx, 1)}
                        aria-label={`Move ${stop.cityName} down`}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(stop)}
                        aria-label={`Edit ${stop.cityName}`}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {stops.length > 2 && (
                        <button
                          type="button"
                          disabled={busyId === stop.id}
                          onClick={() => void handleDeleteStop(stop)}
                          aria-label={`Delete ${stop.cityName}`}
                          className="p-2 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Stop Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stop-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 id="stop-modal-title" className="text-lg font-bold text-[#0F2547]">
                {editingStop
                  ? `Edit Stop: ${editingStop.cityName}`
                  : insertIndex !== undefined
                    ? `Insert Stop Before ${stops[insertIndex]?.cityName || 'Destination'}`
                    : 'Add Intermediate Stop'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close stop dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStop} className="space-y-4">
              <div>
                <label htmlFor="stop-city" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  City or Stop Name
                </label>
                <input
                  id="stop-city"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  placeholder="e.g. Jodhpur"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              {(!editingStop || editingStop.sortOrder > 0) && (
                <div>
                  <label htmlFor="stop-mode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Travel Mode From Previous Stop
                  </label>
                  <select
                    id="stop-mode"
                    value={travelMode}
                    onChange={(e) => setTravelMode(e.target.value as TravelMode)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    {TRAVEL_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stop-arrival" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Planned Arrival
                  </label>
                  <input
                    id="stop-arrival"
                    type="text"
                    value={arrivalTime}
                    onChange={(e) => setArrivalTime(e.target.value)}
                    placeholder="2026-12-03 11:30"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="stop-departure" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Planned Departure
                  </label>
                  <input
                    id="stop-departure"
                    type="text"
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    placeholder="2026-12-03 16:00"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stop-duration" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Stay Duration
                </label>
                <input
                  id="stop-duration"
                  type="text"
                  value={stayDuration}
                  onChange={(e) => setStayDuration(e.target.value)}
                  placeholder="e.g. 2 nights or 4h 30m"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div>
                <label htmlFor="stop-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Stop Notes
                </label>
                <textarea
                  id="stop-notes"
                  rows={3}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Places to see, hotel check-in details, or train platform notes"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingStop ? 'Save Changes' : 'Add Stop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
