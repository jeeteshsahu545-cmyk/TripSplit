import type {
  ExpenseCategory,
  RouteStop,
  SplitType,
  TravelMode,
  Trip,
  TripDetails,
  TripMember,
  User,
  UserRole,
} from '../types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'TripSplit',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`
    );
  }
  return data as T;
}

export interface DashboardPayload {
  trips: Trip[];
  recentExpenses: Array<{
    id: string;
    tripId: string;
    tripName: string;
    currency: string;
    title: string;
    amountPaise: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidByName: string;
  }>;
  upcomingStops: Array<{
    id: string;
    tripId: string;
    tripName: string;
    cityName: string;
    stopType: string;
    travelModeFromPrev: TravelMode | null;
    arrivalTime: string;
    stayDuration: string;
  }>;
}

export interface TripPreview {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  status: string;
  inviteCode: string;
  memberCount: number;
}

export const api = {
  async me(): Promise<{ user: User | null }> {
    return request('/api/auth/session');
  },

  async signup(payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    upiId?: string;
  }): Promise<{ user: User; token: string }> {
    const res = await request<{ user: User; token: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res;
  },

  async login(payload: {
    email: string;
    password: string;
  }): Promise<{ user: User; token: string }> {
    const res = await request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res;
  },

  async demoLogin(email: string): Promise<{ user: User; token: string }> {
    const res = await request<{ user: User; token: string }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    setAuthToken(res.token);
    return res;
  },

  async logout(): Promise<void> {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  async updateProfile(payload: {
    name: string;
    phone: string;
    upiId: string;
    avatarColor: string;
  }): Promise<{ user: User }> {
    return request('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getDashboard(): Promise<DashboardPayload> {
    return request('/api/trips');
  },

  async previewInvite(code: string): Promise<{ preview: TripPreview }> {
    return request(`/api/trips/preview/${encodeURIComponent(code)}`);
  },

  async createTrip(payload: {
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    currency: string;
    initialTravelMode: TravelMode;
  }): Promise<{ trip: Trip }> {
    return request('/api/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async joinTrip(inviteCode: string): Promise<{ tripId: string; alreadyMember?: boolean }> {
    return request('/api/trips/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    });
  },

  async getTripDetails(tripId: string): Promise<TripDetails> {
    return request(`/api/trips/${encodeURIComponent(tripId)}`);
  },

  async updateTrip(
    tripId: string,
    payload: Partial<Pick<Trip, 'name' | 'origin' | 'destination' | 'startDate' | 'endDate' | 'currency' | 'status'>>
  ): Promise<{ trip: Trip }> {
    return request(`/api/trips/${encodeURIComponent(tripId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteTrip(tripId: string): Promise<void> {
    await request(`/api/trips/${encodeURIComponent(tripId)}`, { method: 'DELETE' });
  },

  async resetDemoTrip(tripId: string): Promise<TripDetails> {
    return request(`/api/trips/${encodeURIComponent(tripId)}/reset-demo`, {
      method: 'POST',
    });
  },

  async markMemberLeft(
    tripId: string,
    memberId: string,
    leftAt?: string
  ): Promise<{ members: TripMember[] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(memberId)}/leave`,
      {
        method: 'POST',
        body: JSON.stringify({ leftAt }),
      }
    );
  },

  async reactivateMember(
    tripId: string,
    memberId: string
  ): Promise<{ members: TripMember[] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(memberId)}/reactivate`,
      { method: 'POST' }
    );
  },

  async updateMember(
    tripId: string,
    memberId: string,
    payload: { role?: UserRole; joinedAt?: string }
  ): Promise<{ members: TripMember[] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(memberId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  async addStop(
    tripId: string,
    payload: {
      cityName: string;
      travelModeFromPrev: TravelMode;
      arrivalTime: string;
      departureTime: string;
      stayDuration: string;
      notes: string;
      insertIndex?: number;
    }
  ): Promise<{ stops: RouteStop[] }> {
    return request(`/api/trips/${encodeURIComponent(tripId)}/stops`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateStop(
    tripId: string,
    stopId: string,
    payload: Partial<{
      cityName: string;
      travelModeFromPrev: TravelMode | null;
      arrivalTime: string;
      departureTime: string;
      stayDuration: string;
      notes: string;
    }>
  ): Promise<{ stops: RouteStop[] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/stops/${encodeURIComponent(stopId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  async deleteStop(tripId: string, stopId: string): Promise<{ stops: RouteStop[] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/stops/${encodeURIComponent(stopId)}`,
      { method: 'DELETE' }
    );
  },

  async reorderStops(
    tripId: string,
    orderedStopIds: string[]
  ): Promise<{ stops: RouteStop[] }> {
    return request(`/api/trips/${encodeURIComponent(tripId)}/stops/reorder`, {
      method: 'POST',
      body: JSON.stringify({ orderedStopIds }),
    });
  },

  async addExpense(
    tripId: string,
    payload: {
      title: string;
      amountPaise: number;
      category: ExpenseCategory;
      expenseDate: string;
      paidByMemberId: string;
      splitType: SplitType;
      isFixedAdvance: boolean;
      notes: string;
      participantMemberIds?: string[];
      exactSplits?: Array<{
        memberId: string;
        amountPaise: number;
        explicitIncluded?: boolean;
      }>;
      explicitIncludedMemberIds?: string[];
    }
  ): Promise<{ expenses: TripDetails['expenses'] }> {
    return request(`/api/trips/${encodeURIComponent(tripId)}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateExpense(
    tripId: string,
    expenseId: string,
    payload: {
      title: string;
      amountPaise: number;
      category: ExpenseCategory;
      expenseDate: string;
      paidByMemberId: string;
      splitType: SplitType;
      isFixedAdvance: boolean;
      notes: string;
      participantMemberIds?: string[];
      exactSplits?: Array<{
        memberId: string;
        amountPaise: number;
        explicitIncluded?: boolean;
      }>;
      explicitIncludedMemberIds?: string[];
    }
  ): Promise<{ expenses: TripDetails['expenses'] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  async deleteExpense(
    tripId: string,
    expenseId: string
  ): Promise<{ expenses: TripDetails['expenses'] }> {
    return request(
      `/api/trips/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
      { method: 'DELETE' }
    );
  },
};
