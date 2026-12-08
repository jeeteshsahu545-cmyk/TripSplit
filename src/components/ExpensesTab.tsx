import { useMemo, useState, type FormEvent } from 'react';
import { Edit3, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import type {
  Expense,
  ExpenseCategory,
  SplitType,
  Trip,
  TripMember,
  User,
} from '../types';
import {
  CATEGORY_COLORS,
  EXPENSE_CATEGORIES,
  computeEqualSplit,
  formatMoney,
  getMemberEligibility,
  toPaise,
} from '../utils/finance';

interface ExpensesTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: Expense[];
  currentUser: User;
  onExpensesUpdated: (expenses: Expense[]) => void;
}

export function ExpensesTab({
  trip,
  members,
  expenses,
  currentUser,
  onExpensesUpdated,
}: ExpensesTabProps) {
  const isAdmin = trip.myRole === 'admin';
  const isClosed = trip.status === 'closed';
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ExpenseCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [expenseDate, setExpenseDate] = useState(trip.startDate);
  const [paidByMemberId, setPaidByMemberId] = useState(members[0]?.id || '');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [isFixedAdvance, setIsFixedAdvance] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [explicitIds, setExplicitIds] = useState<string[]>([]);
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'ALL' && exp.category !== categoryFilter) return false;
      if (q && !exp.title.toLowerCase().includes(q) && !exp.notes.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [expenses, categoryFilter, searchQuery]);

  const totalAllPaise = useMemo(
    () => expenses.reduce((s, e) => s + e.amountPaise, 0),
    [expenses]
  );
  const totalFilteredPaise = useMemo(
    () => filteredExpenses.reduce((s, e) => s + e.amountPaise, 0),
    [filteredExpenses]
  );
  const advanceCount = useMemo(
    () => expenses.filter((e) => e.isFixedAdvance).length,
    [expenses]
  );

  function initializeParticipantsForDate(dateStr: string) {
    const eligible = members
      .filter((m) => getMemberEligibility(m, dateStr).eligible)
      .map((m) => m.id);
    setSelectedIds(eligible);
    setExplicitIds([]);
  }

  function openAddModal() {
    setEditingExpense(null);
    setTitle('');
    setAmountInput('');
    setCategory('Food');
    const today = new Date().toISOString().slice(0, 10);
    const defaultDate =
      today >= trip.startDate && today <= trip.endDate ? today : trip.startDate;
    setExpenseDate(defaultDate);
    const myMember = members.find((m) => m.userId === currentUser.id) || members[0];
    setPaidByMemberId(myMember?.id || '');
    setSplitType('equal');
    setIsFixedAdvance(false);
    setNotes('');
    initializeParticipantsForDate(defaultDate);
    setExactInputs({});
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(exp: Expense) {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmountInput((exp.amountPaise / 100).toFixed(2));
    setCategory(exp.category);
    setExpenseDate(exp.expenseDate.slice(0, 10));
    setPaidByMemberId(exp.paidByMemberId);
    setSplitType(exp.splitType);
    setIsFixedAdvance(exp.isFixedAdvance);
    setNotes(exp.notes);
    setSelectedIds(exp.splits.map((s) => s.memberId));
    setExplicitIds(exp.splits.filter((s) => s.explicitIncluded).map((s) => s.memberId));
    const exactMap: Record<string, string> = {};
    for (const s of exp.splits) {
      exactMap[s.memberId] = (s.amountPaise / 100).toFixed(2);
    }
    setExactInputs(exactMap);
    setError(null);
    setModalOpen(true);
  }

  function handleDateChange(nextDate: string) {
    setExpenseDate(nextDate);
    if (!editingExpense) {
      initializeParticipantsForDate(nextDate);
    }
  }

  function toggleParticipant(memberId: string, isIneligible: boolean) {
    if (isIneligible && !isAdmin) return;
    setSelectedIds((prev) => {
      const exists = prev.includes(memberId);
      if (exists) {
        setExplicitIds((ex) => ex.filter((id) => id !== memberId));
        return prev.filter((id) => id !== memberId);
      }
      if (isIneligible) {
        setExplicitIds((ex) => Array.from(new Set([...ex, memberId])));
      }
      return [...prev, memberId];
    });
  }

  const parsedTotalPaise = useMemo(() => {
    try {
      const val = Number(amountInput);
      if (!Number.isFinite(val) || val <= 0) return 0;
      return toPaise(val);
    } catch {
      return 0;
    }
  }, [amountInput]);

  const equalPreviewMap = useMemo(() => {
    if (splitType !== 'equal' || parsedTotalPaise <= 0 || selectedIds.length === 0) {
      return new Map<string, number>();
    }
    const splits = computeEqualSplit(parsedTotalPaise, selectedIds);
    return new Map(splits.map((s) => [s.memberId, s.amountPaise]));
  }, [splitType, parsedTotalPaise, selectedIds]);

  const exactSumPaise = useMemo(() => {
    return selectedIds.reduce((sum, id) => {
      const val = Number(exactInputs[id] || 0);
      if (!Number.isFinite(val) || val < 0) return sum;
      return sum + Math.round(val * 100);
    }, 0);
  }, [selectedIds, exactInputs]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (parsedTotalPaise <= 0) {
      setError('Please enter a valid expense amount greater than 0.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one participant to split this expense.');
      return;
    }

    if (splitType === 'exact' && exactSumPaise !== parsedTotalPaise) {
      setError(
        `Exact split amounts sum to ${formatMoney(exactSumPaise, trip.currency)}, which must match total ${formatMoney(parsedTotalPaise, trip.currency)}.`
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        amountPaise: parsedTotalPaise,
        category,
        expenseDate,
        paidByMemberId,
        splitType,
        isFixedAdvance,
        notes,
        participantMemberIds: splitType === 'equal' ? selectedIds : undefined,
        exactSplits:
          splitType === 'exact'
            ? selectedIds.map((id) => ({
                memberId: id,
                amountPaise: Math.round(Number(exactInputs[id] || 0) * 100),
                explicitIncluded: explicitIds.includes(id),
              }))
            : undefined,
        explicitIncludedMemberIds: explicitIds,
      };

      const res = editingExpense
        ? await api.updateExpense(trip.id, editingExpense.id, payload)
        : await api.addExpense(trip.id, payload);

      onExpensesUpdated(res.expenses);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteExpense(exp: Expense) {
    setDeletingId(exp.id);
    setError(null);
    try {
      const res = await api.deleteExpense(trip.id, exp.id);
      onExpensesUpdated(res.expenses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete expense.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F2547]">Expense Ledger</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {expenses.length} expenses · Late joiners and early leavers are filtered automatically by date.
          </p>
        </div>
        {!isClosed && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        )}
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Total Trip Spend</span>
          <span className="text-sm font-bold font-mono-num text-[#0F2547]">
            {formatMoney(totalAllPaise, trip.currency)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Showing ({filteredExpenses.length})</span>
          <span className="text-sm font-bold font-mono-num text-[#EA580C]">
            {formatMoney(totalFilteredPaise, trip.currency)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Advance Fixed Bookings</span>
          <span className="text-sm font-bold font-mono-num text-[#0F2547]">
            {advanceCount}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              categoryFilter === 'ALL'
                ? 'bg-white text-[#0F2547] shadow-xs'
                : 'text-slate-600 hover:text-[#0F2547]'
            }`}
          >
            All
          </button>
          {EXPENSE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                categoryFilter === cat
                  ? 'bg-white text-[#0F2547] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F2547]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search expenses..."
            aria-label="Search expenses"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
          />
        </div>
      </div>

      {error && !modalOpen && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Expense List */}
      {filteredExpenses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
            <Receipt className="w-5 h-5 text-[#0F2547]" />
          </div>
          <p className="text-sm font-bold text-[#0F2547]">No matching expenses</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {expenses.length === 0
              ? 'Log your first shared expense such as hotel bookings, train tickets, or group meals.'
              : 'Try clearing your search term or switching back to All categories.'}
          </p>
          {expenses.length === 0 && !isClosed && (
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg"
            >
              Log First Expense
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExpenses.map((exp) => {
            const payer = memberMap.get(exp.paidByMemberId);
            const canDelete = isAdmin || exp.createdByUserId === currentUser.id;
            return (
              <div
                key={exp.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[exp.category] }}
                        aria-hidden="true"
                      />
                      <h3 className="text-base font-bold text-[#0F2547]">{exp.title}</h3>
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-slate-700">{exp.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{exp.expenseDate.slice(0, 10)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Paid by <strong className="text-[#0F2547]">{payer?.name || 'Member'}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{exp.splitType} split</span>
                      {exp.isFixedAdvance && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#EA580C] font-semibold">Advance Fixed Cost</span>
                        </>
                      )}
                    </div>
                    {exp.notes && <p className="text-xs text-slate-600 pt-1">{exp.notes}</p>}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-lg font-bold font-mono-num text-[#0F2547]">
                        {formatMoney(exp.amountPaise, trip.currency)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Split across {exp.splits.length}
                      </div>
                    </div>
                    {!isClosed && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          aria-label={`Edit expense ${exp.title}`}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === exp.id}
                            onClick={() => void handleDeleteExpense(exp)}
                            aria-label={`Delete expense ${exp.title}`}
                            className="p-2 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Participant Shares */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
                  {exp.splits.map((s) => {
                    const m = memberMap.get(s.memberId);
                    return (
                      <div key={s.memberId} className="inline-flex items-center gap-1.5">
                        <span className="font-medium text-slate-700">{m?.name || 'Member'}:</span>
                        <span className="font-mono-num text-[#0F2547]">
                          {formatMoney(s.amountPaise, trip.currency)}
                        </span>
                        {s.explicitIncluded && (
                          <span className="text-[11px] text-[#EA580C]">(Admin included)</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 shadow-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 id="expense-modal-title" className="text-lg font-bold text-[#0F2547]">
                {editingExpense ? `Edit Expense: ${editingExpense.title}` : 'Add Trip Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close expense dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div role="alert" className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="exp-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Expense Title
                </label>
                <input
                  id="exp-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Jaipur Hotel Booking"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="exp-amount" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Amount ({trip.currency})
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="exp-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Category
                  </label>
                  <select
                    id="exp-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="exp-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Expense Date
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="exp-payer" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Paid By (Single Payer)
                  </label>
                  <select
                    id="exp-payer"
                    value={paidByMemberId}
                    onChange={(e) => setPaidByMemberId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.status === 'left' ? '(Left)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 py-2 px-3 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFixedAdvance}
                    onChange={(e) => setIsFixedAdvance(e.target.checked)}
                    className="rounded border-slate-300 text-[#F97316] focus:ring-[#F97316]"
                  />
                  Fixed advance cost (hotel, cab, tickets)
                </label>
              </div>

              {/* Split Type */}
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Split Method
                </span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSplitType('equal')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      splitType === 'equal'
                        ? 'bg-white text-[#0F2547] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Equal Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitType('exact')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      splitType === 'exact'
                        ? 'bg-white text-[#0F2547] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Exact Amounts
                  </button>
                </div>
              </div>

              {/* Participants with Late Joiner & Early Leaver Rules */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Participants ({selectedIds.length} selected)
                  </span>
                  {splitType === 'exact' && parsedTotalPaise > 0 && (
                    <span
                      className={`text-xs font-mono-num font-semibold ${
                        exactSumPaise === parsedTotalPaise ? 'text-emerald-700' : 'text-[#EA580C]'
                      }`}
                    >
                      {exactSumPaise === parsedTotalPaise
                        ? 'Exact sum matched'
                        : `Remaining: ${formatMoney(parsedTotalPaise - exactSumPaise, trip.currency)}`}
                    </span>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {members.map((m) => {
                    const eligibility = getMemberEligibility(m, expenseDate);
                    const isChecked = selectedIds.includes(m.id);
                    const isIneligible = !eligibility.eligible;
                    const disabled = isIneligible && !isAdmin;
                    const equalShare = equalPreviewMap.get(m.id) ?? 0;

                    return (
                      <div
                        key={m.id}
                        className={`p-3 flex items-center justify-between gap-3 ${
                          isIneligible ? 'bg-slate-50/70' : 'bg-white'
                        }`}
                      >
                        <label
                          className={`flex items-start gap-2.5 flex-1 min-w-0 ${
                            disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={disabled}
                            onChange={() => toggleParticipant(m.id, isIneligible)}
                            className="mt-0.5 rounded border-slate-300 text-[#F97316] focus:ring-[#F97316]"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#0F2547]">
                              {m.name}
                            </div>
                            {isIneligible ? (
                              <div className="text-[11px] text-[#EA580C]">
                                {eligibility.reason === 'late_joiner'
                                  ? `Joined later (${m.joinedAt.slice(0, 10)})`
                                  : `Left earlier (${m.leftAt?.slice(0, 10)})`}
                                {isAdmin
                                  ? ' · Check to explicitly include (Admin)'
                                  : ' · Excluded by join/leave date'}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-500">
                                Eligible on {expenseDate}
                              </div>
                            )}
                          </div>
                        </label>

                        {splitType === 'equal' ? (
                          <span className="text-xs font-mono-num font-semibold text-[#0F2547] shrink-0">
                            {isChecked && parsedTotalPaise > 0
                              ? formatMoney(equalShare, trip.currency)
                              : '—'}
                          </span>
                        ) : (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={!isChecked}
                            value={isChecked ? exactInputs[m.id] ?? '' : ''}
                            onChange={(e) =>
                              setExactInputs((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            aria-label={`Exact amount for ${m.name}`}
                            placeholder="0.00"
                            className="w-24 px-2 py-1 text-xs font-mono-num text-right border border-slate-300 rounded-md disabled:bg-slate-100"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="exp-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  id="exp-notes"
                  type="text"
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Receipt details or partial participation note"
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
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
