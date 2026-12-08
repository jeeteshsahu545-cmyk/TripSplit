import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Compass,
  Copy,
  MapPin,
  Plus,
  Receipt,
  Route,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { DashboardPayload } from '../api/client';
import { api } from '../api/client';
import type { TravelMode, Trip } from '../types';
import { CATEGORY_COLORS, formatMoney } from '../utils/finance';

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  error: string | null;
  isDemoUser?: boolean;
  onRefresh: () => Promise<void>;
  onSelectTrip: (tripId: string) => void;
  onJoinSuccess: (tripId: string) => Promise<void>;
  onLaunchDemo?: () => Promise<void>;
}

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'THB', 'JPY'];
const TRAVEL_MODES: Array<{ value: TravelMode; label: string }> = [
  { value: 'train', label: 'Train' },
  { value: 'car_cab', label: 'Car / Cab' },
  { value: 'bus', label: 'Bus' },
  { value: 'flight', label: 'Flight' },
  { value: 'bike', label: 'Bike / Two-Wheeler' },
  { value: 'walking', label: 'Walking' },
];

export function DashboardView({
  data,
  loading,
  error,
  isDemoUser,
  onRefresh,
  onSelectTrip,
  onJoinSuccess,
  onLaunchDemo,
}: DashboardViewProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [copiedTripId, setCopiedTripId] = useState<string | null>(null);
  const [launchingDemo, setLaunchingDemo] = useState(false);

  // Create Trip Form
  const [tripName, setTripName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('2026-12-10');
  const [endDate, setEndDate] = useState('2026-12-15');
  const [currency, setCurrency] = useState('INR');
  const [initialMode, setInitialMode] = useState<TravelMode>('train');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join Trip Form
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const trips = data?.trips ?? [];
  const activeTrips = trips.filter((t) => t.status === 'active');
  const totalSpendInr = trips
    .filter((t) => t.currency === 'INR')
    .reduce((sum, t) => sum + (t.totalExpenditurePaise ?? 0), 0);
  const totalMembersAcross = trips.reduce((sum, t) => sum + (t.memberCount ?? 0), 0);

  async function handleCopyTripCode(trip: Trip) {
    try {
      await navigator.clipboard.writeText(trip.inviteCode);
      setCopiedTripId(trip.id);
      setTimeout(() => setCopiedTripId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleCreateTrip(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await api.createTrip({
        name: tripName,
        origin,
        destination,
        startDate,
        endDate,
        currency,
        initialTravelMode: initialMode,
      });
      setShowCreateModal(false);
      setTripName('');
      setOrigin('');
      setDestination('');
      await onRefresh();
      onSelectTrip(res.trip.id);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create trip.');
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinTrip(e: FormEvent) {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const res = await api.joinTrip(inviteCode);
      setShowJoinModal(false);
      setInviteCode('');
      await onJoinSuccess(res.tripId);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Failed to join trip.');
    } finally {
      setJoining(false);
    }
  }

  async function handleLaunchDemoClick() {
    if (!onLaunchDemo) return;
    setLaunchingDemo(true);
    try {
      await onLaunchDemo();
    } finally {
      setLaunchingDemo(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
        <div className="flex items-center justify-between">
          <div className="h-8 w-52 bg-slate-200 rounded-lg animate-pulse" />
          <div className="h-9 w-44 bg-slate-200 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-8"
    >
      {isDemoUser && (
        <div
          role="region"
          aria-label="Demo Account Notice"
          className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong className="text-[#0F2547]">DEMO DATA ·</strong> You are signed into the
            pre-filled Rajasthan Trip judge demonstration account. Real user accounts never receive
            sample expenses automatically.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-4 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="px-3 py-1.5 bg-white border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Executive Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2547] tracking-tight">
            Travel Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage multi-stop routes, shared expenses, and live settlements across your group trips.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setJoinError(null);
              setShowJoinModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F2547] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            Join Trip
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Trip
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Active Trips</div>
            <div className="text-2xl font-bold text-[#0F2547] font-mono-num mt-1.5">
              {activeTrips.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {trips.length} total trips joined
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4 text-[#0F2547]" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Total Expenditure</div>
            <div className="text-2xl font-bold text-[#0F2547] font-mono-num mt-1.5">
              {formatMoney(totalSpendInr, 'INR', { compactWhole: true })}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Tracked across INR trips
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4 text-[#F97316]" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Travellers</div>
            <div className="text-2xl font-bold text-[#0F2547] font-mono-num mt-1.5">
              {totalMembersAcross}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Combined trip memberships
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-[#0F2547]" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Upcoming Stops</div>
            <div className="text-2xl font-bold text-[#0F2547] font-mono-num mt-1.5">
              {data?.upcomingStops.length ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Scheduled route legs
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center shrink-0">
            <Route className="w-4 h-4 text-[#F97316]" />
          </div>
        </div>
      </div>

      {/* Trips Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#0F2547]">Your Trips</h2>
          {!isDemoUser && onLaunchDemo && trips.length > 0 && !trips.some((t) => t.isDemo) && (
            <button
              type="button"
              onClick={() => void handleLaunchDemoClick()}
              disabled={launchingDemo}
              className="text-xs font-semibold text-[#EA580C] hover:underline disabled:opacity-60"
            >
              {launchingDemo ? 'Opening Demo...' : 'Open Rajasthan Demo (DEMO DATA)'}
            </button>
          )}
        </div>

        {trips.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-5">
            <svg
              viewBox="0 0 120 80"
              className="w-28 h-20 mx-auto"
              aria-hidden="true"
            >
              <rect x="6" y="10" width="108" height="60" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
              <path d="M24 50 C 44 26, 74 56, 96 28" fill="none" stroke="#0F2547" strokeWidth="2.5" strokeDasharray="4 4" />
              <circle cx="24" cy="50" r="6" fill="#0F2547" />
              <circle cx="60" cy="40" r="5" fill="#FFFFFF" stroke="#0F2547" strokeWidth="2.5" />
              <circle cx="96" cy="28" r="6" fill="#F97316" />
            </svg>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[#0F2547]">Plan your first group trip</h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Create a multi-stop itinerary, enter an invite code from your group, or explore the
                separate pre-filled Rajasthan Trip demo workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg transition-colors"
              >
                Create First Trip
              </button>
              {onLaunchDemo && (
                <button
                  type="button"
                  onClick={() => void handleLaunchDemoClick()}
                  disabled={launchingDemo}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors disabled:opacity-60"
                >
                  {launchingDemo ? 'Opening Demo...' : 'Open Rajasthan Demo (DEMO DATA)'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {trips.map((trip: Trip) => (
              <div
                key={trip.id}
                className="bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-all duration-150 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#0F2547] truncate">
                          {trip.name}
                        </h3>
                        {trip.isDemo && (
                          <span className="text-[11px] font-bold text-[#EA580C] tracking-wide shrink-0">
                            DEMO DATA
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-700">
                          {trip.origin} to {trip.destination}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {trip.startDate} to {trip.endDate}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        trip.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {trip.status === 'active' ? 'Active' : 'Closed'}
                    </span>
                  </div>

                  {/* Mini Route Visualization Bar */}
                  <div className="px-3 py-2 bg-slate-50 border border-slate-100 rounded-lg flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F2547] truncate">{trip.origin}</span>
                    <span className="flex-1 h-px border-t border-dashed border-slate-300 mx-1" aria-hidden="true" />
                    <span className="text-[11px] font-mono-num text-slate-500 shrink-0">
                      {trip.currency}
                    </span>
                    <span className="flex-1 h-px border-t border-dashed border-slate-300 mx-1" aria-hidden="true" />
                    <span className="font-semibold text-[#EA580C] truncate">{trip.destination}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {trip.memberCount ?? 1} members
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      Code: <strong className="text-[#0F2547]">{trip.inviteCode}</strong>
                      <button
                        type="button"
                        onClick={() => void handleCopyTripCode(trip)}
                        aria-label={`Copy invite code for ${trip.name}`}
                        className="p-0.5 text-slate-400 hover:text-[#0F2547]"
                      >
                        {copiedTripId === trip.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </span>
                    <span className="capitalize">
                      Role: <strong className="text-[#0F2547]">{trip.myRole}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <div>
                    <div className="text-[11px] text-slate-500">Total Spend</div>
                    <div className="text-lg font-bold font-mono-num text-[#0F2547]">
                      {formatMoney(trip.totalExpenditurePaise ?? 0, trip.currency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTrip(trip.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg transition-colors"
                  >
                    Open Workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Expenses & Upcoming Stops */}
      {trips.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F2547] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#F97316]" />
                Recent Expenses
              </h2>
            </div>
            {(data?.recentExpenses.length ?? 0) === 0 ? (
              <div className="py-8 text-center space-y-1.5 border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm font-semibold text-[#0F2547]">No expenses recorded yet</p>
                <p className="text-xs text-slate-500">
                  Open any trip workspace to log hotel, travel, or meal expenses.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data?.recentExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs mt-1.5 shrink-0"
                        style={{
                          backgroundColor: CATEGORY_COLORS[exp.category] || '#64748B',
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectTrip(exp.tripId)}
                          className="text-sm font-semibold text-[#0F2547] hover:text-[#EA580C] truncate block text-left"
                        >
                          {exp.title}
                        </button>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {exp.tripName} · {exp.category} · Paid by {exp.paidByName} ·{' '}
                          {exp.expenseDate.slice(0, 10)}
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-semibold font-mono-num text-[#0F2547] shrink-0">
                      {formatMoney(exp.amountPaise, exp.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F2547] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#F97316]" />
                Upcoming Route Stops
              </h2>
            </div>
            {(data?.upcomingStops.length ?? 0) === 0 ? (
              <div className="py-8 text-center space-y-1.5 border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm font-semibold text-[#0F2547]">No upcoming stops</p>
                <p className="text-xs text-slate-500">
                  Add stops inside an active trip to build your group timeline.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data?.upcomingStops.map((stop) => (
                  <div
                    key={stop.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectTrip(stop.tripId)}
                        className="text-sm font-semibold text-[#0F2547] hover:text-[#EA580C] truncate block text-left"
                      >
                        {stop.cityName}
                      </button>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {stop.tripName} · {stop.arrivalTime || 'Time TBD'} ·{' '}
                        {stop.stayDuration || 'Stay TBD'}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-600 shrink-0 capitalize">
                      {stop.stopType}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Create Trip Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-trip-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 id="create-trip-title" className="text-lg font-bold text-[#0F2547]">
                Create New Trip
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close create trip dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateTrip} className="space-y-4">
              <div>
                <label htmlFor="new-trip-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Trip Name
                </label>
                <input
                  id="new-trip-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={tripName}
                  onChange={(e) => setTripName(e.target.value)}
                  placeholder="e.g. Manali Winter Roadtrip"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-trip-origin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Origin City
                  </label>
                  <input
                    id="new-trip-origin"
                    type="text"
                    required
                    minLength={2}
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="e.g. Chandigarh"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="new-trip-dest" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Final Destination
                  </label>
                  <input
                    id="new-trip-dest"
                    type="text"
                    required
                    minLength={2}
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="e.g. Manali"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-trip-start" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Start Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="new-trip-start"
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="new-trip-end" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    End Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="new-trip-end"
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-trip-currency" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Base Currency
                  </label>
                  <select
                    id="new-trip-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-trip-mode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Initial Travel Mode
                  </label>
                  <select
                    id="new-trip-mode"
                    value={initialMode}
                    onChange={(e) => setInitialMode(e.target.value as TravelMode)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    {TRAVEL_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Trip Modal */}
      {showJoinModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-trip-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between mb-5">
              <h2 id="join-trip-title" className="text-lg font-bold text-[#0F2547]">
                Join Ongoing Trip
              </h2>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                aria-label="Close join trip dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {joinError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {joinError}
              </div>
            )}

            <form onSubmit={handleJoinTrip} className="space-y-4">
              <div>
                <label htmlFor="join-code-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Invitation Code
                </label>
                <input
                  id="join-code-input"
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="e.g. RAJ2026"
                  className="w-full px-3 py-2.5 text-sm font-mono-num uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                <p className="text-xs text-slate-500 mt-1.5">
                  Your join timestamp will be recorded automatically so earlier expenses are skipped by default.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={joining}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg disabled:opacity-60"
                >
                  {joining ? 'Joining...' : 'Join Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
}
