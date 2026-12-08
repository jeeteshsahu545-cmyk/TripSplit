import type {
  CategoryBreakdownItem,
  DaySpendingItem,
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  MemberBalance,
  SettlementTransaction,
  TripAnalytics,
  TripMember,
} from '../types';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Stay',
  'Food',
  'Transport',
  'Activities',
  'Shopping',
  'Other',
];

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  Stay: '#0F2547',
  Food: '#F97316',
  Transport: '#2563EB',
  Activities: '#0D9488',
  Shopping: '#D97706',
  Other: '#64748B',
};

export const CURRENCY_META: Record<string, { symbol: string; locale: string }> = {
  INR: { symbol: '₹', locale: 'en-IN' },
  USD: { symbol: '$', locale: 'en-US' },
  EUR: { symbol: '€', locale: 'en-IE' },
  GBP: { symbol: '£', locale: 'en-GB' },
  AED: { symbol: 'AED ', locale: 'en-AE' },
  THB: { symbol: '฿', locale: 'th-TH' },
  JPY: { symbol: '¥', locale: 'ja-JP' },
};

export function toPaise(amount: number | string): number {
  const parsed = typeof amount === 'string' ? Number(amount.trim()) : amount;
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Amount must be a valid non-negative number.');
  }
  return Math.round(parsed * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatMoney(
  paise: number,
  currency: string = 'INR',
  options?: { compactWhole?: boolean; showSign?: boolean }
): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const isNeg = paise < 0;
  const absPaise = Math.abs(Math.round(paise));
  const value = absPaise / 100;
  const showDecimals = !(options?.compactWhole && absPaise % 100 === 0);

  const formattedNumber = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(value);

  const prefix = isNeg ? '-' : options?.showSign && absPaise > 0 ? '+' : '';
  return `${prefix}${meta.symbol}${formattedNumber}`;
}

export function computeEqualSplit(
  totalPaise: number,
  participantMemberIds: string[]
): ExpenseSplit[] {
  if (!Number.isInteger(totalPaise) || totalPaise <= 0) {
    throw new Error('Expense total must be a positive integer in paise.');
  }
  const uniqueIds = Array.from(new Set(participantMemberIds));
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one participant for the expense split.');
  }

  const count = uniqueIds.length;
  const baseShare = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  return uniqueIds.map((memberId, index) => ({
    memberId,
    amountPaise: baseShare + (index < remainder ? 1 : 0),
    explicitIncluded: false,
  }));
}

export function validateExactSplits(
  totalPaise: number,
  splits: Array<{ memberId: string; amountPaise: number; explicitIncluded?: boolean }>
): ExpenseSplit[] {
  if (!Number.isInteger(totalPaise) || totalPaise <= 0) {
    throw new Error('Expense total must be a positive integer in paise.');
  }
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new Error('Exact split requires at least one participant.');
  }

  const seen = new Set<string>();
  const normalized: ExpenseSplit[] = [];
  let sum = 0;

  for (const split of splits) {
    if (seen.has(split.memberId)) {
      throw new Error('Duplicate member found in expense split.');
    }
    seen.add(split.memberId);

    if (!Number.isInteger(split.amountPaise) || split.amountPaise < 0) {
      throw new Error('Each split amount must be a non-negative integer in paise.');
    }
    if (split.amountPaise > 0) {
      normalized.push({
        memberId: split.memberId,
        amountPaise: split.amountPaise,
        explicitIncluded: Boolean(split.explicitIncluded),
      });
      sum += split.amountPaise;
    }
  }

  if (normalized.length === 0) {
    throw new Error('At least one participant must have a positive split amount.');
  }
  if (sum !== totalPaise) {
    throw new Error(
      `Split amounts sum to ${sum} paise, which does not match total ${totalPaise} paise.`
    );
  }

  return normalized;
}

export interface EligibilityResult {
  eligible: boolean;
  reason: 'active' | 'late_joiner' | 'left_early';
}

/**
 * Evaluates whether a trip member is eligible by default for an expense on `expenseDate`.
 * Supports both date-only strings (`YYYY-MM-DD`) and full ISO datetimes (`YYYY-MM-DDTHH:mm...`).
 */
export function getMemberEligibility(
  member: Pick<TripMember, 'joinedAt' | 'leftAt' | 'status'>,
  expenseDate: string
): EligibilityResult {
  const expDay = expenseDate.slice(0, 10);
  const joinDay = member.joinedAt.slice(0, 10);
  const hasExpTime = expenseDate.length > 10 && expenseDate.includes('T');
  const hasJoinTime = member.joinedAt.length > 10 && member.joinedAt.includes('T');

  if (hasExpTime && hasJoinTime) {
    const expMs = Date.parse(expenseDate);
    const joinMs = Date.parse(member.joinedAt);
    if (!Number.isNaN(expMs) && !Number.isNaN(joinMs) && expMs < joinMs) {
      return { eligible: false, reason: 'late_joiner' };
    }
  } else if (expDay < joinDay) {
    return { eligible: false, reason: 'late_joiner' };
  }

  if (member.leftAt) {
    const leftDay = member.leftAt.slice(0, 10);
    const hasLeftTime = member.leftAt.length > 10 && member.leftAt.includes('T');
    if (hasExpTime && hasLeftTime) {
      const expMs = Date.parse(expenseDate);
      const leftMs = Date.parse(member.leftAt);
      if (!Number.isNaN(expMs) && !Number.isNaN(leftMs) && expMs > leftMs) {
        return { eligible: false, reason: 'left_early' };
      }
    } else if (expDay > leftDay) {
      return { eligible: false, reason: 'left_early' };
    }
  }

  return { eligible: true, reason: 'active' };
}

export function calculateBalances(
  members: TripMember[],
  expenses: Expense[]
): MemberBalance[] {
  const paidMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    consumedMap.set(m.id, 0);
  }

  for (const exp of expenses) {
    paidMap.set(
      exp.paidByMemberId,
      (paidMap.get(exp.paidByMemberId) ?? 0) + exp.amountPaise
    );

    for (const split of exp.splits) {
      consumedMap.set(
        split.memberId,
        (consumedMap.get(split.memberId) ?? 0) + split.amountPaise
      );
    }
  }

  return members.map((m) => {
    const paidPaise = paidMap.get(m.id) ?? 0;
    const consumedPaise = consumedMap.get(m.id) ?? 0;
    return {
      memberId: m.id,
      name: m.name,
      role: m.role,
      status: m.status,
      avatarColor: m.avatarColor,
      paidPaise,
      consumedPaise,
      netPaise: paidPaise - consumedPaise,
    };
  });
}

/**
 * Deterministic greedy min-cash-flow debt simplification.
 * Cancels circular debts (A -> B -> C -> A) and minimizes transaction count.
 */
export function simplifyDebts(balances: MemberBalance[]): SettlementTransaction[] {
  const creditors = balances
    .filter((b) => b.netPaise > 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: b.netPaise }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const debtors = balances
    .filter((b) => b.netPaise < 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: -b.netPaise }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const transactions: SettlementTransaction[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Math.min(debtor.amount, creditor.amount);

    if (transfer > 0) {
      transactions.push({
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: creditor.memberId,
        toName: creditor.name,
        amountPaise: transfer,
      });
    }

    debtor.amount -= transfer;
    creditor.amount -= transfer;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transactions;
}

export function computeTripAnalytics(
  members: TripMember[],
  expenses: Expense[]
): TripAnalytics {
  const totalExpenditurePaise = expenses.reduce(
    (sum, exp) => sum + exp.amountPaise,
    0
  );
  const balances = calculateBalances(members, expenses);
  const settlements = simplifyDebts(balances);

  const memberCount = members.length || 1;
  const perPersonAveragePaise = Math.round(totalExpenditurePaise / memberCount);

  // Category breakdown
  const catSums = new Map<ExpenseCategory, { amountPaise: number; count: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    catSums.set(cat, { amountPaise: 0, count: 0 });
  }
  for (const exp of expenses) {
    const entry = catSums.get(exp.category) ?? { amountPaise: 0, count: 0 };
    entry.amountPaise += exp.amountPaise;
    entry.count += 1;
    catSums.set(exp.category, entry);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = EXPENSE_CATEGORIES.map((cat) => {
    const entry = catSums.get(cat)!;
    const percentage =
      totalExpenditurePaise > 0
        ? Math.round((entry.amountPaise / totalExpenditurePaise) * 1000) / 10
        : 0;
    return {
      category: cat,
      amountPaise: entry.amountPaise,
      percentage,
      count: entry.count,
      color: CATEGORY_COLORS[cat],
    };
  }).filter((item) => item.amountPaise > 0);

  // Day-wise spending trend
  const dayMap = new Map<string, { amountPaise: number; count: number }>();
  for (const exp of expenses) {
    const dayKey = exp.expenseDate.slice(0, 10);
    const existing = dayMap.get(dayKey) ?? { amountPaise: 0, count: 0 };
    existing.amountPaise += exp.amountPaise;
    existing.count += 1;
    dayMap.set(dayKey, existing);
  }

  const dayWiseSpending: DaySpendingItem[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => {
      const parsed = new Date(`${date}T00:00:00`);
      const label = Number.isNaN(parsed.getTime())
        ? date
        : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return {
        date,
        label,
        amountPaise: data.amountPaise,
        count: data.count,
      };
    });

  return {
    totalExpenditurePaise,
    perPersonAveragePaise,
    activeMemberCount: members.filter((m) => m.status === 'active').length,
    expenseCount: expenses.length,
    balances,
    settlements,
    categoryBreakdown,
    dayWiseSpending,
  };
}
