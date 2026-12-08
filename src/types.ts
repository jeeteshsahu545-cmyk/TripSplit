export type UserRole = 'admin' | 'member';

export type TripStatus = 'active' | 'closed';

export type TravelMode =
  | 'car_cab'
  | 'bus'
  | 'train'
  | 'flight'
  | 'bike'
  | 'walking';

export type ExpenseCategory =
  | 'Stay'
  | 'Food'
  | 'Transport'
  | 'Activities'
  | 'Shopping'
  | 'Other';

export type SplitType = 'equal' | 'exact';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  upiId?: string;
  avatarColor: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface TripMember {
  id: string;
  tripId: string;
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: UserRole;
  status: 'active' | 'left';
  joinedAt: string;
  leftAt: string | null;
}

export interface RouteStop {
  id: string;
  tripId: string;
  cityName: string;
  stopType: 'origin' | 'intermediate' | 'destination';
  sortOrder: number;
  travelModeFromPrev: TravelMode | null;
  arrivalTime: string;
  departureTime: string;
  stayDuration: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseSplit {
  id?: string;
  expenseId?: string;
  memberId: string;
  amountPaise: number;
  explicitIncluded: boolean;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amountPaise: number;
  category: ExpenseCategory;
  expenseDate: string;
  paidByMemberId: string;
  splitType: SplitType;
  isFixedAdvance: boolean;
  notes: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  splits: ExpenseSplit[];
}

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  inviteCode: string;
  status: TripStatus;
  isDemo?: boolean;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  memberCount?: number;
  totalExpenditurePaise?: number;
  myRole?: UserRole;
}

export interface TripDetails {
  trip: Trip;
  members: TripMember[];
  stops: RouteStop[];
  expenses: Expense[];
}

export interface MemberBalance {
  memberId: string;
  name: string;
  role: UserRole;
  status: 'active' | 'left';
  avatarColor: string;
  paidPaise: number;
  consumedPaise: number;
  netPaise: number;
}

export interface SettlementTransaction {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountPaise: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amountPaise: number;
  percentage: number;
  count: number;
  color: string;
}

export interface DaySpendingItem {
  date: string;
  label: string;
  amountPaise: number;
  count: number;
}

export interface TripAnalytics {
  totalExpenditurePaise: number;
  perPersonAveragePaise: number;
  activeMemberCount: number;
  expenseCount: number;
  balances: MemberBalance[];
  settlements: SettlementTransaction[];
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseSpending: DaySpendingItem[];
}
