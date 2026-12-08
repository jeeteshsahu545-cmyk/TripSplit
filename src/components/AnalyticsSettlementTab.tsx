import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  PieChart,
  Receipt,
  Scale,
  ShieldCheck,
  Unlock,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client';
import type { Expense, Trip, TripMember } from '../types';
import { computeTripAnalytics, formatMoney } from '../utils/finance';

interface AnalyticsSettlementTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: Expense[];
  onTripUpdated: (trip: Trip) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AnalyticsSettlementTab({
  trip,
  members,
  expenses,
  onTripUpdated,
}: AnalyticsSettlementTabProps) {
  const isAdmin = trip.myRole === 'admin';
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [activeDayDate, setActiveDayDate] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analytics = useMemo(
    () => computeTripAnalytics(members, expenses),
    [members, expenses]
  );

  const maxPaidOrConsumed = useMemo(() => {
    let maxVal = 1;
    for (const b of analytics.balances) {
      maxVal = Math.max(maxVal, b.paidPaise, b.consumedPaise);
    }
    return maxVal;
  }, [analytics.balances]);

  const maxDaySpend = useMemo(() => {
    let maxVal = 1;
    for (const d of analytics.dayWiseSpending) {
      maxVal = Math.max(maxVal, d.amountPaise);
    }
    return maxVal;
  }, [analytics.dayWiseSpending]);

  const activeDay = useMemo(() => {
    if (analytics.dayWiseSpending.length === 0) return null;
    if (activeDayDate) {
      return (
        analytics.dayWiseSpending.find((d) => d.date === activeDayDate) ??
        analytics.dayWiseSpending[0]
      );
    }
    return analytics.dayWiseSpending.reduce((peak, cur) =>
      cur.amountPaise > peak.amountPaise ? cur : peak
    );
  }, [analytics.dayWiseSpending, activeDayDate]);

  // SVG Donut math
  const donutSegments = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return analytics.categoryBreakdown.map((item) => {
      const fraction =
        analytics.totalExpenditurePaise > 0
          ? item.amountPaise / analytics.totalExpenditurePaise
          : 0;
      const strokeLength = fraction * circumference;
      const seg = {
        ...item,
        radius,
        circumference,
        strokeLength,
        dashOffset: -offset,
      };
      offset += strokeLength;
      return seg;
    });
  }, [analytics.categoryBreakdown, analytics.totalExpenditurePaise]);

  const hoveredCategoryData = useMemo(
    () =>
      hoveredCat
        ? analytics.categoryBreakdown.find((c) => c.category === hoveredCat) ?? null
        : null,
    [analytics.categoryBreakdown, hoveredCat]
  );

  async function handleCopySummary() {
    const lines = [
      `${trip.name} — Settlement Summary (${trip.startDate} to ${trip.endDate})`,
      `Total Spend: ${formatMoney(analytics.totalExpenditurePaise, trip.currency)}`,
      '',
      'Settlement Plan:',
      ...(analytics.settlements.length === 0
        ? ['All members are already settled.']
        : analytics.settlements.map(
            (s) =>
              `- ${s.fromName} pays ${s.toName}: ${formatMoney(s.amountPaise, trip.currency)}`
          )),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setError('Clipboard access unavailable.');
    }
  }

  async function handleToggleTripStatus() {
    setError(null);
    setUpdatingStatus(true);
    try {
      const nextStatus = trip.status === 'active' ? 'closed' : 'active';
      const res = await api.updateTrip(trip.id, { status: nextStatus });
      onTripUpdated(res.trip);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update trip status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F2547] tracking-tight">
            {trip.status === 'closed'
              ? 'Final End-of-Trip Analysis & Settlement'
              : 'Live Balances, Analytics & Settlement Preview'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Deterministic integer-paise settlement minimizing total transfers across the group.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2547] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copiedSummary ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedSummary ? 'Summary Copied' : 'Copy Settlement'}
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => void handleToggleTripStatus()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
                trip.status === 'active'
                  ? 'bg-[#0F2547] hover:bg-[#173463]'
                  : 'bg-[#F97316] hover:bg-[#EA580C]'
              }`}
            >
              {trip.status === 'active' ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Close Trip & Finalize
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Reopen Trip
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Closed Trip Navy Banner */}
      {trip.status === 'closed' && (
        <div className="rounded-xl bg-[#0F2547] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#1E3A6D]">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F97316] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold">End-of-Trip Report Finalized</div>
              <div className="text-xs text-slate-300 mt-0.5">
                All balances and minimized transfers are locked for final payout across {members.length} members.
              </div>
            </div>
          </div>
          <div className="text-xs font-mono-num text-orange-300 font-semibold shrink-0">
            {analytics.settlements.length}{' '}
            {analytics.settlements.length === 1 ? 'transfer' : 'transfers'} needed
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Total Trip Cost</div>
            <div className="text-2xl font-bold font-mono-num text-[#0F2547] mt-1">
              {formatMoney(analytics.totalExpenditurePaise, trip.currency)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {analytics.expenseCount}{' '}
              {analytics.expenseCount === 1 ? 'recorded expense' : 'recorded expenses'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-[#0F2547]/5 text-[#0F2547] flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Avg. Spend / Person</div>
            <div className="text-2xl font-bold font-mono-num text-[#0F2547] mt-1">
              {formatMoney(analytics.perPersonAveragePaise, trip.currency)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Across {members.length} trip {members.length === 1 ? 'member' : 'members'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#0F2547] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Settlement Transfers</div>
            <div className="text-2xl font-bold font-mono-num text-[#EA580C] mt-1">
              {analytics.settlements.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Minimized payment steps
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-[#F97316]/10 text-[#EA580C] flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500">Trip Status</div>
            <div
              className={`text-2xl font-bold mt-1 ${
                trip.status === 'closed' ? 'text-[#0F2547]' : 'text-emerald-700'
              }`}
            >
              {trip.status === 'closed' ? 'Closed' : 'Active'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {trip.status === 'closed' ? 'Final report locked' : 'Live running balances'}
            </div>
          </div>
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              trip.status === 'closed'
                ? 'bg-[#0F2547]/5 text-[#0F2547]'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {trip.status === 'closed' ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Receipt className="w-4 h-4" />
            )}
          </div>
        </div>
      </div>

      {/* Settlement Plan + Live Balances Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0F2547]">Minimized Settlement Plan</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Circular debts are cancelled automatically to minimize transfers.
              </p>
            </div>
            {analytics.settlements.length > 0 && (
              <span className="text-[11px] font-semibold font-mono-num text-[#EA580C] shrink-0">
                {analytics.settlements.length}{' '}
                {analytics.settlements.length === 1 ? 'step' : 'steps'}
              </span>
            )}
          </div>

          {analytics.settlements.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[#0F2547]">All Balances Settled</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Everyone in this trip has an exact net balance of zero. Nobody owes anything right now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {analytics.settlements.map((tx, idx) => (
                <div
                  key={`${tx.fromMemberId}-${tx.toMemberId}-${idx}`}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 transition-colors space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#0F2547] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(tx.fromName)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0F2547] truncate">
                          {tx.fromName}
                        </div>
                        <div className="text-[11px] text-slate-500">Pays</div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center px-2 shrink-0">
                      <span className="text-xs font-bold font-mono-num text-[#EA580C]">
                        {formatMoney(tx.amountPaise, trip.currency)}
                      </span>
                      <div className="flex items-center gap-1 mt-0.5 text-slate-400">
                        <span className="w-5 h-px bg-slate-300" />
                        <ArrowRight className="w-3.5 h-3.5 text-[#F97316]" />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 min-w-0 justify-end text-right">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0F2547] truncate">
                          {tx.toName}
                        </div>
                        <div className="text-[11px] text-slate-500">Receives</div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-[#F97316] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(tx.toName)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0F2547]">Individual Balances</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Net difference between out-of-pocket payments and consumed trip share.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Consumed</th>
                  <th className="py-3 px-4 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {analytics.balances.map((b) => (
                  <tr key={b.memberId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            b.netPaise > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : b.netPaise < 0
                                ? 'bg-orange-100 text-[#EA580C]'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {getInitials(b.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F2547] truncate">{b.name}</div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            {b.role} · {b.status}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {formatMoney(b.paidPaise, trip.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {formatMoney(b.consumedPaise, trip.currency)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-bold ${
                        b.netPaise > 0
                          ? 'text-emerald-700'
                          : b.netPaise < 0
                            ? 'text-[#EA580C]'
                            : 'text-slate-500'
                      }`}
                    >
                      {b.netPaise > 0
                        ? `Gets ${formatMoney(b.netPaise, trip.currency)}`
                        : b.netPaise < 0
                          ? `Owes ${formatMoney(-b.netPaise, trip.currency)}`
                          : 'Settled'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Analytics Charts */}
      {expenses.length === 0 ? (
        <section className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-[#0F2547]/5 text-[#0F2547] flex items-center justify-center mx-auto">
            <BarChart3 className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-[#0F2547]">No Analytics Yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Add expenses in the Expenses tab to populate category breakdowns, day-wise spending trends, and paid-vs-consumed charts.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Category Breakdown Donut Chart */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-[#F97316]" />
                <h3 className="text-base font-bold text-[#0F2547]">Category Breakdown</h3>
              </div>
              <span className="text-xs text-slate-400">Hover to inspect</span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="relative w-36 h-36 xl:w-40 xl:h-40 shrink-0">
                <svg
                  viewBox="0 0 160 160"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label="Category spending donut chart"
                >
                  <circle
                    cx="80"
                    cy="80"
                    r="58"
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="22"
                  />
                  {donutSegments.map((seg) => {
                    const isActive = hoveredCat === seg.category;
                    const isDimmed = hoveredCat !== null && !isActive;
                    return (
                      <circle
                        key={seg.category}
                        cx="80"
                        cy="80"
                        r={seg.radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={isActive ? '26' : '22'}
                        strokeDasharray={`${seg.strokeLength} ${seg.circumference}`}
                        strokeDashoffset={seg.dashOffset}
                        opacity={isDimmed ? 0.35 : 1}
                        className="transition-all duration-150 cursor-pointer"
                        onMouseEnter={() => setHoveredCat(seg.category)}
                        onMouseLeave={() => setHoveredCat(null)}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                  <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                    {hoveredCategoryData ? hoveredCategoryData.category : 'Total'}
                  </span>
                  <span className="text-sm font-bold font-mono-num text-[#0F2547] mt-0.5">
                    {hoveredCategoryData
                      ? formatMoney(hoveredCategoryData.amountPaise, trip.currency, {
                          compactWhole: true,
                        })
                      : formatMoney(analytics.totalExpenditurePaise, trip.currency, {
                          compactWhole: true,
                        })}
                  </span>
                  {hoveredCategoryData && (
                    <span className="text-[10px] font-semibold font-mono-num text-[#EA580C]">
                      {hoveredCategoryData.percentage}% of spend
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-1 w-full min-w-0 space-y-2">
                {analytics.categoryBreakdown.map((item) => {
                  const isActive = hoveredCat === item.category;
                  return (
                    <button
                      type="button"
                      key={item.category}
                      onMouseEnter={() => setHoveredCat(item.category)}
                      onMouseLeave={() => setHoveredCat(null)}
                      onFocus={() => setHoveredCat(item.category)}
                      onBlur={() => setHoveredCat(null)}
                      className={`w-full text-left rounded-lg px-2.5 py-1.5 transition-colors space-y-1 ${
                        isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-semibold text-slate-700 whitespace-nowrap">
                            {item.category}
                          </span>
                        </div>
                        <div className="font-mono-num text-[#0F2547] font-semibold shrink-0">
                          {formatMoney(item.amountPaise, trip.currency, { compactWhole: true })}{' '}
                          <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${Math.max(4, item.percentage)}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Day-wise Spending Trend */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0F2547]" />
                <h3 className="text-base font-bold text-[#0F2547]">Day-Wise Spending Trend</h3>
              </div>
              {activeDay && (
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700">
                  <span className="font-semibold text-[#0F2547]">{activeDay.label}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span>
                    {activeDay.count === 1 ? '1 expense' : `${activeDay.count} expenses`}
                  </span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="font-mono-num font-bold text-[#EA580C]">
                    {formatMoney(activeDay.amountPaise, trip.currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-1">
              {analytics.dayWiseSpending.map((day) => {
                const widthPct = Math.max(
                  4,
                  Math.round((day.amountPaise / maxDaySpend) * 100)
                );
                const isSelected = activeDay?.date === day.date;
                return (
                  <button
                    type="button"
                    key={day.date}
                    onMouseEnter={() => setActiveDayDate(day.date)}
                    onFocus={() => setActiveDayDate(day.date)}
                    onClick={() => setActiveDayDate(day.date)}
                    className={`w-full text-left rounded-lg p-2 -mx-2 transition-colors space-y-1.5 ${
                      isSelected ? 'bg-orange-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-700">
                        {day.label}{' '}
                        <span className="text-slate-400">
                          ({day.count === 1 ? '1 expense' : `${day.count} expenses`})
                        </span>
                      </span>
                      <span className="font-mono-num font-semibold text-[#0F2547]">
                        {formatMoney(day.amountPaise, trip.currency)}
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-md overflow-hidden">
                      <div
                        className={`h-full rounded-md transition-all duration-300 ${
                          isSelected ? 'bg-[#EA580C]' : 'bg-[#F97316]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Paid vs Consumed Comparison */}
          <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0F2547]">
                  Paid vs. Consumed Comparison
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Side-by-side breakdown of upfront spend vs. actual participant share per traveler.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-3 h-3 rounded-xs bg-[#0F2547]" />
                  Paid
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-3 h-3 rounded-xs bg-[#F97316]" />
                  Consumed
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analytics.balances.map((b) => {
                const paidPct = Math.round((b.paidPaise / maxPaidOrConsumed) * 100);
                const consumedPct = Math.round((b.consumedPaise / maxPaidOrConsumed) * 100);
                return (
                  <div
                    key={b.memberId}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-[#0F2547] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(b.name)}
                        </div>
                        <span className="text-xs font-bold text-[#0F2547] truncate">
                          {b.name}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-mono-num font-bold shrink-0 ${
                          b.netPaise > 0
                            ? 'text-emerald-700'
                            : b.netPaise < 0
                              ? 'text-[#EA580C]'
                              : 'text-slate-500'
                        }`}
                      >
                        {b.netPaise > 0
                          ? `+${formatMoney(b.netPaise, trip.currency, { compactWhole: true })}`
                          : b.netPaise < 0
                            ? `-${formatMoney(-b.netPaise, trip.currency, { compactWhole: true })}`
                            : 'Settled'}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-600">
                          <span>Paid upfront</span>
                          <span className="font-mono-num font-semibold text-[#0F2547]">
                            {formatMoney(b.paidPaise, trip.currency)}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-200/70 rounded-md overflow-hidden">
                          <div
                            className="h-full bg-[#0F2547] rounded-md transition-all duration-300"
                            style={{ width: `${Math.max(paidPct, b.paidPaise > 0 ? 2 : 0)}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-600">
                          <span>Consumed share</span>
                          <span className="font-mono-num font-semibold text-[#EA580C]">
                            {formatMoney(b.consumedPaise, trip.currency)}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-200/70 rounded-md overflow-hidden">
                          <div
                            className="h-full bg-[#F97316] rounded-md transition-all duration-300"
                            style={{
                              width: `${Math.max(consumedPct, b.consumedPaise > 0 ? 2 : 0)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
