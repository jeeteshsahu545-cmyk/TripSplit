import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBalances,
  computeEqualSplit,
  computeTripAnalytics,
  formatMoney,
  getMemberEligibility,
  simplifyDebts,
  toPaise,
  validateExactSplits,
} from './finance';
import type { Expense, TripMember } from '../types';

function makeMember(
  id: string,
  name: string,
  joinedAt: string,
  leftAt: string | null = null,
  role: 'admin' | 'member' = 'member'
): TripMember {
  return {
    id,
    tripId: 'trip-1',
    userId: `u-${id}`,
    name,
    email: `${name.toLowerCase()}@example.com`,
    avatarColor: '#0F2547',
    role,
    status: leftAt ? 'left' : 'active',
    joinedAt,
    leftAt,
  };
}

function makeExpense(
  id: string,
  title: string,
  amountPaise: number,
  paidByMemberId: string,
  expenseDate: string,
  splits: Array<{ memberId: string; amountPaise: number; explicitIncluded?: boolean }>,
  category: Expense['category'] = 'Food',
  isFixedAdvance = false
): Expense {
  return {
    id,
    tripId: 'trip-1',
    title,
    amountPaise,
    category,
    expenseDate,
    paidByMemberId,
    splitType: 'equal',
    isFixedAdvance,
    notes: '',
    createdByUserId: 'u-aman',
    createdAt: expenseDate,
    updatedAt: expenseDate,
    splits: splits.map((s) => ({
      memberId: s.memberId,
      amountPaise: s.amountPaise,
      explicitIncluded: Boolean(s.explicitIncluded),
    })),
  };
}

test('toPaise converts decimal amounts accurately without float drift', () => {
  assert.equal(toPaise(100), 10000);
  assert.equal(toPaise('19.99'), 1999);
  assert.equal(toPaise(1234.56), 123456);
  assert.throws(() => toPaise(-5));
  assert.throws(() => toPaise('abc'));
});

test('computeEqualSplit handles uneven amounts with exact paise conservation', () => {
  const splits = computeEqualSplit(10000, ['m1', 'm2', 'm3']);
  assert.deepEqual(
    splits.map((s) => s.amountPaise),
    [3334, 3333, 3333]
  );
  const sum = splits.reduce((acc, s) => acc + s.amountPaise, 0);
  assert.equal(sum, 10000);

  const odd = computeEqualSplit(101, ['a', 'b', 'c', 'd']);
  assert.deepEqual(
    odd.map((s) => s.amountPaise),
    [26, 25, 25, 25]
  );
  assert.equal(
    odd.reduce((acc, s) => acc + s.amountPaise, 0),
    101
  );
});

test('validateExactSplits enforces exact sum matching totalPaise', () => {
  const valid = validateExactSplits(5000, [
    { memberId: 'm1', amountPaise: 3000 },
    { memberId: 'm2', amountPaise: 2000 },
  ]);
  assert.equal(valid.length, 2);
  assert.throws(() =>
    validateExactSplits(5000, [
      { memberId: 'm1', amountPaise: 3000 },
      { memberId: 'm2', amountPaise: 1999 },
    ])
  );
});

test('late joiner and early leaver eligibility rules match trip dates', () => {
  const lateJoiner = makeMember('neha', 'Neha', '2026-12-04T09:00:00.000Z');
  assert.deepEqual(getMemberEligibility(lateJoiner, '2026-12-02'), {
    eligible: false,
    reason: 'late_joiner',
  });
  assert.deepEqual(getMemberEligibility(lateJoiner, '2026-12-04'), {
    eligible: true,
    reason: 'active',
  });

  const earlyLeaver = makeMember(
    'karan',
    'Karan',
    '2026-12-01T09:00:00.000Z',
    '2026-12-03T18:00:00.000Z'
  );
  assert.deepEqual(getMemberEligibility(earlyLeaver, '2026-12-03'), {
    eligible: true,
    reason: 'active',
  });
  assert.deepEqual(getMemberEligibility(earlyLeaver, '2026-12-05'), {
    eligible: false,
    reason: 'left_early',
  });
});

test('circular debts (A -> B -> C -> A) cancel cleanly in debt simplification', () => {
  const members = [
    makeMember('a', 'Aman', '2026-12-01'),
    makeMember('b', 'Riya', '2026-12-01'),
    makeMember('c', 'Karan', '2026-12-01'),
  ];
  const expenses = [
    // Aman pays 3000 split among Aman & Riya (Riya owes Aman 1500)
    makeExpense('e1', 'Stop 1', 3000, 'a', '2026-12-01', [
      { memberId: 'a', amountPaise: 1500 },
      { memberId: 'b', amountPaise: 1500 },
    ]),
    // Riya pays 3000 split among Riya & Karan (Karan owes Riya 1500)
    makeExpense('e2', 'Stop 2', 3000, 'b', '2026-12-02', [
      { memberId: 'b', amountPaise: 1500 },
      { memberId: 'c', amountPaise: 1500 },
    ]),
    // Karan pays 3000 split among Karan & Aman (Aman owes Karan 1500)
    makeExpense('e3', 'Stop 3', 3000, 'c', '2026-12-03', [
      { memberId: 'c', amountPaise: 1500 },
      { memberId: 'a', amountPaise: 1500 },
    ]),
  ];

  const balances = calculateBalances(members, expenses);
  for (const b of balances) {
    assert.equal(b.netPaise, 0);
  }
  const settlements = simplifyDebts(balances);
  assert.equal(settlements.length, 0);
});

test('Rajasthan sample scenario with late joiner Neha computes exact balances and minimal settlements', () => {
  const members = [
    makeMember('aman', 'Aman', '2026-12-01T08:00:00.000Z', null, 'admin'),
    makeMember('riya', 'Riya', '2026-12-01T08:30:00.000Z'),
    makeMember('karan', 'Karan', '2026-12-01T08:45:00.000Z'),
    makeMember('neha', 'Neha', '2026-12-04T10:00:00.000Z'),
  ];

  // Day 1 fixed hotel: ₹9,000 (900,000 paise) paid by Aman, shared by Aman, Riya, Karan
  const hotelSplits = computeEqualSplit(900000, ['aman', 'riya', 'karan']);
  // Day 2 dinner: ₹2,400 (240,000 paise) paid by Riya, shared by Aman, Riya, Karan
  const dinnerSplits = computeEqualSplit(240000, ['aman', 'riya', 'karan']);
  // Day 4 scooter: ₹1,200 (120,000 paise) paid by Karan, shared by all 4 including Neha
  const scooterSplits = computeEqualSplit(120000, ['aman', 'riya', 'karan', 'neha']);

  const expenses = [
    makeExpense('e1', 'Jaipur Hotel Booking', 900000, 'aman', '2026-12-01', hotelSplits, 'Stay', true),
    makeExpense('e2', 'Jaipur Dinner', 240000, 'riya', '2026-12-02', dinnerSplits, 'Food'),
    makeExpense('e3', 'Pushkar Scooter Rental', 120000, 'karan', '2026-12-04', scooterSplits, 'Transport'),
  ];

  const analytics = computeTripAnalytics(members, expenses);
  assert.equal(analytics.totalExpenditurePaise, 1260000);

  // Consumed:
  // Aman: 3000 + 800 + 300 = 4100 (410,000), Paid: 9000 -> Net: +4900 (490,000)
  // Riya: 3000 + 800 + 300 = 4100 (410,000), Paid: 2400 -> Net: -1700 (-170,000)
  // Karan: 3000 + 800 + 300 = 4100 (410,000), Paid: 1200 -> Net: -2900 (-290,000)
  // Neha: 300 (30,000), Paid: 0 -> Net: -300 (-30,000)
  const byId = Object.fromEntries(analytics.balances.map((b) => [b.memberId, b]));
  assert.equal(byId.aman.netPaise, 490000);
  assert.equal(byId.riya.netPaise, -170000);
  assert.equal(byId.karan.netPaise, -290000);
  assert.equal(byId.neha.netPaise, -30000);

  const netSum = analytics.balances.reduce((sum, b) => sum + b.netPaise, 0);
  assert.equal(netSum, 0);

  // Settlements: Karan -> Aman ₹2900, Riya -> Aman ₹1700, Neha -> Aman ₹300 (3 minimal txns)
  assert.equal(analytics.settlements.length, 3);
  assert.equal(
    analytics.settlements.reduce((sum, s) => sum + s.amountPaise, 0),
    490000
  );
  assert.equal(formatMoney(490000, 'INR', { compactWhole: true }), '₹4,900');
});
