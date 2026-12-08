import { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  Info,
  Receipt,
  RefreshCw,
  RotateCcw,
  Route,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  Expense,
  RouteStop,
  Trip,
  TripDetails,
  TripMember,
  User,
} from '../types';
import { formatMoney } from '../utils/finance';
import { AnalyticsSettlementTab } from './AnalyticsSettlementTab';
import { ExpensesTab } from './ExpensesTab';
import { MembersTab } from './MembersTab';
import { RoutePlannerTab } from './RoutePlannerTab';

type WorkspaceTab = 'route' | 'expenses' | 'members' | 'analytics';

interface TripWorkspaceProps {
  details: TripDetails;
  currentUser: User;
  syncing: boolean;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onUpdateDetails: (updater: (prev: TripDetails) => TripDetails) => void;
}

export function TripWorkspace({
  details,
  currentUser,
  syncing,
  onBack,
  onRefresh,
  onUpdateDetails,
}: TripWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('route');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [demoNoticeError, setDemoNoticeError] = useState<string | null>(null);

  const { trip, members, stops, expenses } = details;
  const totalPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);

  async function handleCopyInviteLink() {
    const url = `${window.location.origin}/?join=${encodeURIComponent(trip.inviteCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleResetDemoData() {
    setDemoNoticeError(null);
    setResettingDemo(true);
    try {
      const reset = await api.resetDemoTrip(trip.id);
      onUpdateDetails(() => reset);
    } catch (err) {
      setDemoNoticeError(err instanceof Error ? err.message : 'Failed to reset demo data.');
    } finally {
      setResettingDemo(false);
    }
  }

  function handleStopsUpdated(nextStops: RouteStop[]) {
    onUpdateDetails((prev) => ({
      ...prev,
      stops: nextStops,
      trip:
        nextStops.length >= 2
          ? {
              ...prev.trip,
              origin: nextStops[0].cityName,
              destination: nextStops[nextStops.length - 1].cityName,
            }
          : prev.trip,
    }));
  }

  function handleExpensesUpdated(nextExpenses: Expense[]) {
    onUpdateDetails((prev) => ({ ...prev, expenses: nextExpenses }));
  }

  function handleMembersUpdated(nextMembers: TripMember[]) {
    onUpdateDetails((prev) => ({ ...prev, members: nextMembers }));
  }

  function handleTripUpdated(nextTrip: Trip) {
    onUpdateDetails((prev) => ({ ...prev, trip: nextTrip }));
  }

  const tabs: Array<{ id: WorkspaceTab; label: string; Icon: typeof Route }> = [
    { id: 'route', label: 'Route Planner', Icon: Route },
    { id: 'expenses', label: 'Expenses', Icon: Receipt },
    { id: 'members', label: 'Members', Icon: Users },
    { id: 'analytics', label: 'Balances & Settlement', Icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      {trip.isDemo && (
        <div
          role="region"
          aria-label="Demo Data Notice"
          className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-[#EA580C] mt-0.5 shrink-0" />
            <div className="text-xs text-slate-700 leading-relaxed">
              <span className="font-bold text-[#0F2547] tracking-wide mr-1.5">
                DEMO DATA ·
              </span>
              Pre-filled <strong>Rajasthan Trip</strong> scenario (Delhi → Jaipur → Ajmer → Pushkar → Udaipur).
              Neha joined on Day 4 and is automatically excluded from Day 1 hotel (₹9,000) and Day 2 dinner (₹2,400). Real user trips remain separate and untouched.
              {demoNoticeError && (
                <div className="text-red-700 font-medium mt-1">{demoNoticeError}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={resettingDemo}
            onClick={() => void handleResetDemoData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F2547] bg-white border border-orange-200 hover:bg-orange-100/60 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 self-start sm:self-center"
          >
            <RotateCcw className={`w-3.5 h-3.5 text-[#EA580C] ${resettingDemo ? 'animate-spin' : ''}`} />
            {resettingDemo ? 'Resetting...' : 'Reset Demo Data'}
          </button>
        </div>
      )}

      {/* Trip Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F2547] mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Dashboard
            </button>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-bold text-[#0F2547] tracking-tight">
                {trip.name}
              </h1>
              {trip.isDemo && (
                <span className="text-xs font-bold text-[#EA580C] tracking-wide">
                  DEMO DATA
                </span>
              )}
              <span
                className={`text-xs font-semibold ${
                  trip.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {trip.status === 'active' ? 'Active Trip' : 'Closed'}
              </span>
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
              <span>
                {trip.origin} to {trip.destination}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {trip.startDate} to {trip.endDate}
              </span>
              <span aria-hidden="true">·</span>
              <span>{members.length} members</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold text-[#0F2547]">
                Total {formatMoney(totalPaise, trip.currency)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F2547] bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
            >
              {copiedInvite ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedInvite ? 'Copied Link' : `Invite (${trip.inviteCode})`}
            </button>
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </div>

        {/* Workspace Tabs */}
        <div
          role="tablist"
          aria-label="Trip sections"
          className="grid grid-cols-2 sm:flex sm:items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {tabs.map((t) => {
            const Icon = t.Icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#0F2547] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F2547]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F97316]' : ''}`} />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'route' && (
          <RoutePlannerTab
            trip={trip}
            stops={stops}
            onStopsUpdated={handleStopsUpdated}
          />
        )}
        {activeTab === 'expenses' && (
          <ExpensesTab
            trip={trip}
            members={members}
            expenses={expenses}
            currentUser={currentUser}
            onExpensesUpdated={handleExpensesUpdated}
          />
        )}
        {activeTab === 'members' && (
          <MembersTab
            trip={trip}
            members={members}
            currentUser={currentUser}
            onMembersUpdated={handleMembersUpdated}
          />
        )}
        {activeTab === 'analytics' && (
          <AnalyticsSettlementTab
            trip={trip}
            members={members}
            expenses={expenses}
            onTripUpdated={handleTripUpdated}
          />
        )}
      </div>
    </div>
  );
}
