import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  requireAuth,
  setSessionCookie,
  verifyCsrfForMutations,
  type AuthenticatedRequest,
} from './server/auth';
import { db, hashPassword, seedDemoRajasthanTrip, verifyPassword } from './server/db';
import {
  computeEqualSplit,
  EXPENSE_CATEGORIES,
  getMemberEligibility,
  validateExactSplits,
} from './src/utils/finance';
import type {
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  RouteStop,
  TravelMode,
  Trip,
  TripMember,
  UserRole,
} from './src/types';

const PORT = Number(process.env.PORT || 3000);
const VALID_TRAVEL_MODES = new Set<TravelMode>([
  'car_cab',
  'bus',
  'train',
  'flight',
  'bike',
  'walking',
]);
const VALID_CATEGORIES = new Set<ExpenseCategory>(EXPENSE_CATEGORIES);
const VALID_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'THB', 'JPY']);
const AVATAR_PALETTE = ['#0F2547', '#EA580C', '#0D9488', '#2563EB', '#B45309', '#4338CA'];

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 7; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function getMembership(tripId: string, userId: string): {
  id: string;
  role: UserRole;
  status: 'active' | 'left';
  joinedAt: string;
  leftAt: string | null;
} | null {
  const row = db
    .prepare(
      'SELECT id, role, status, joined_at, left_at FROM trip_members WHERE trip_id = ? AND user_id = ?'
    )
    .get(tripId, userId) as
    | {
        id: string;
        role: UserRole;
        status: 'active' | 'left';
        joined_at: string;
        left_at: string | null;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    status: row.status,
    joinedAt: row.joined_at,
    leftAt: row.left_at,
  };
}

function getTripRow(tripId: string): Trip | null {
  const row = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    origin: String(row.origin),
    destination: String(row.destination),
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    currency: String(row.currency),
    inviteCode: String(row.invite_code),
    status: row.status as 'active' | 'closed',
    isDemo: Number(row.is_demo) === 1,
    createdByUserId: String(row.created_by_user_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    closedAt: row.closed_at ? String(row.closed_at) : null,
  };
}

function loadTripMembers(tripId: string): TripMember[] {
  const rows = db
    .prepare(`
      SELECT tm.id, tm.trip_id, tm.user_id, tm.role, tm.status, tm.joined_at, tm.left_at,
             u.name, u.email, u.avatar_color
      FROM trip_members tm
      JOIN users u ON u.id = tm.user_id
      WHERE tm.trip_id = ?
      ORDER BY tm.joined_at ASC, u.name ASC
    `)
    .all(tripId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    tripId: String(r.trip_id),
    userId: String(r.user_id),
    name: String(r.name),
    email: String(r.email),
    avatarColor: String(r.avatar_color),
    role: r.role as UserRole,
    status: r.status as 'active' | 'left',
    joinedAt: String(r.joined_at),
    leftAt: r.left_at ? String(r.left_at) : null,
  }));
}

function loadTripStops(tripId: string): RouteStop[] {
  const rows = db
    .prepare('SELECT * FROM route_stops WHERE trip_id = ? ORDER BY sort_order ASC')
    .all(tripId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    tripId: String(r.trip_id),
    cityName: String(r.city_name),
    stopType: r.stop_type as 'origin' | 'intermediate' | 'destination',
    sortOrder: Number(r.sort_order),
    travelModeFromPrev: r.travel_mode_from_prev
      ? (String(r.travel_mode_from_prev) as TravelMode)
      : null,
    arrivalTime: String(r.arrival_time || ''),
    departureTime: String(r.departure_time || ''),
    stayDuration: String(r.stay_duration || ''),
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

function loadTripExpenses(tripId: string): Expense[] {
  const expRows = db
    .prepare(
      'SELECT * FROM expenses WHERE trip_id = ? ORDER BY expense_date DESC, created_at DESC'
    )
    .all(tripId) as Array<Record<string, unknown>>;

  const splitRows = db
    .prepare(`
      SELECT es.*
      FROM expense_splits es
      JOIN expenses e ON e.id = es.expense_id
      WHERE e.trip_id = ?
    `)
    .all(tripId) as Array<Record<string, unknown>>;

  const splitMap = new Map<string, ExpenseSplit[]>();
  for (const s of splitRows) {
    const expId = String(s.expense_id);
    const list = splitMap.get(expId) ?? [];
    list.push({
      id: String(s.id),
      expenseId: expId,
      memberId: String(s.member_id),
      amountPaise: Number(s.amount_paise),
      explicitIncluded: Number(s.explicit_included) === 1,
    });
    splitMap.set(expId, list);
  }

  return expRows.map((e) => ({
    id: String(e.id),
    tripId: String(e.trip_id),
    title: String(e.title),
    amountPaise: Number(e.amount_paise),
    category: e.category as ExpenseCategory,
    expenseDate: String(e.expense_date),
    paidByMemberId: String(e.paid_by_member_id),
    splitType: e.split_type as 'equal' | 'exact',
    isFixedAdvance: Number(e.is_fixed_advance) === 1,
    notes: String(e.notes || ''),
    createdByUserId: String(e.created_by_user_id),
    createdAt: String(e.created_at),
    updatedAt: String(e.updated_at),
    splits: splitMap.get(String(e.id)) ?? [],
  }));
}

function normalizeRouteStopOrder(tripId: string): void {
  const rows = db
    .prepare('SELECT id, travel_mode_from_prev FROM route_stops WHERE trip_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(tripId) as Array<{ id: string; travel_mode_from_prev: string | null }>;

  const updateStmt = db.prepare(`
    UPDATE route_stops
    SET sort_order = ?, stop_type = ?, travel_mode_from_prev = ?, updated_at = ?
    WHERE id = ?
  `);
  const now = new Date().toISOString();
  const total = rows.length;

  rows.forEach((row, idx) => {
    const stopType =
      idx === 0 ? 'origin' : idx === total - 1 && total > 1 ? 'destination' : 'intermediate';
    const mode = idx === 0 ? null : row.travel_mode_from_prev || 'car_cab';
    updateStmt.run(idx, stopType, mode, now, row.id);
  });

  if (rows.length >= 1) {
    const first = db
      .prepare('SELECT city_name FROM route_stops WHERE id = ?')
      .get(rows[0].id) as { city_name: string } | undefined;
    const last = db
      .prepare('SELECT city_name FROM route_stops WHERE id = ?')
      .get(rows[rows.length - 1].id) as { city_name: string } | undefined;
    if (first && last) {
      db.prepare('UPDATE trips SET origin = ?, destination = ?, updated_at = ? WHERE id = ?').run(
        first.city_name,
        last.city_name,
        now,
        tripId
      );
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'TripSplit' });
  });

  // ---------------- AUTH ROUTES ----------------

  app.post('/api/auth/signup', (req: Request, res: Response) => {
    if (!verifyCsrfForMutations(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 24) : '';
    const upiId = typeof req.body?.upiId === 'string' ? req.body.upiId.trim().slice(0, 64) : '';

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Name must be between 2 and 60 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
      | { id: string }
      | undefined;
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = `user-${crypto.randomUUID()}`;
    const avatarColor = AVATAR_PALETTE[crypto.randomInt(0, AVATAR_PALETTE.length)];
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, phone, upi_id, avatar_color, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(userId, name, email, passwordHash, phone, upiId, avatarColor, createdAt);

    const session = createSession(userId);
    setSessionCookie(res, session.token, session.expiresAt);

    res.status(201).json({
      token: session.token,
      user: {
        id: userId,
        name,
        email,
        phone,
        upiId,
        avatarColor,
        isDemo: false,
        createdAt,
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    if (!verifyCsrfForMutations(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
      | Record<string, unknown>
      | undefined;

    if (!user || !verifyPassword(password, String(user.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session = createSession(String(user.id));
    setSessionCookie(res, session.token, session.expiresAt);

    res.json({
      token: session.token,
      user: {
        id: String(user.id),
        name: String(user.name),
        email: String(user.email),
        phone: String(user.phone || ''),
        upiId: String(user.upi_id || ''),
        avatarColor: String(user.avatar_color),
        isDemo: Number(user.is_demo) === 1,
        createdAt: String(user.created_at),
      },
    });
  });

  app.post('/api/auth/demo-login', (req: Request, res: Response) => {
    if (!verifyCsrfForMutations(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : 'aman@tripsplit.demo';

    const user = db
      .prepare('SELECT * FROM users WHERE email = ? AND is_demo = 1')
      .get(email) as Record<string, unknown> | undefined;

    if (!user) {
      res.status(404).json({ error: 'Demo account not found.' });
      return;
    }

    const session = createSession(String(user.id));
    setSessionCookie(res, session.token, session.expiresAt);

    res.json({
      token: session.token,
      user: {
        id: String(user.id),
        name: String(user.name),
        email: String(user.email),
        phone: String(user.phone || ''),
        upiId: String(user.upi_id || ''),
        avatarColor: String(user.avatar_color),
        isDemo: true,
        createdAt: String(user.created_at),
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.sessionToken) {
      deleteSession(req.sessionToken);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    let token: string | null = null;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.headers.cookie) {
      const parts = req.headers.cookie.split(';');
      for (const part of parts) {
        const idx = part.indexOf('=');
        if (idx !== -1 && part.slice(0, idx).trim() === 'tripsplit_session') {
          token = decodeURIComponent(part.slice(idx + 1).trim());
          break;
        }
      }
    }
    if (!token || token.length < 16) {
      res.json({ authenticated: false, user: null });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const row = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.phone, u.upi_id, u.avatar_color, u.is_demo, u.created_at, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(tokenHash) as Record<string, unknown> | undefined;

    if (!row || Date.parse(String(row.expires_at)) <= Date.now()) {
      res.json({ authenticated: false, user: null });
      return;
    }

    res.json({
      authenticated: true,
      user: {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        phone: String(row.phone || ''),
        upiId: String(row.upi_id || ''),
        avatarColor: String(row.avatar_color),
        isDemo: Number(row.is_demo) === 1,
        createdAt: String(row.created_at),
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : user.name;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 24) : user.phone;
    const upiId = typeof req.body?.upiId === 'string' ? req.body.upiId.trim().slice(0, 64) : user.upiId;
    const avatarColor =
      typeof req.body?.avatarColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.avatarColor)
        ? req.body.avatarColor
        : user.avatarColor;

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Name must be between 2 and 60 characters.' });
      return;
    }

    db.prepare(`
      UPDATE users SET name = ?, phone = ?, upi_id = ?, avatar_color = ? WHERE id = ?
    `).run(name, phone, upiId, avatarColor, user.id);

    res.json({
      user: {
        ...user,
        name,
        phone,
        upiId,
        avatarColor,
      },
    });
  });

  // ---------------- INVITE PREVIEW (PUBLIC SAFE) ----------------

  app.get('/api/trips/preview/:code', (req: Request, res: Response) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Invite code is required.' });
      return;
    }
    const trip = db
      .prepare(`
        SELECT t.id, t.name, t.origin, t.destination, t.start_date, t.end_date, t.currency, t.status, t.invite_code,
               (SELECT COUNT(*) FROM trip_members tm WHERE tm.trip_id = t.id AND tm.status = 'active') as member_count
        FROM trips t
        WHERE t.invite_code = ?
      `)
      .get(code) as Record<string, unknown> | undefined;

    if (!trip) {
      res.status(404).json({ error: 'No trip found with that invite code.' });
      return;
    }

    res.json({
      preview: {
        id: String(trip.id),
        name: String(trip.name),
        origin: String(trip.origin),
        destination: String(trip.destination),
        startDate: String(trip.start_date),
        endDate: String(trip.end_date),
        currency: String(trip.currency),
        status: String(trip.status),
        inviteCode: String(trip.invite_code),
        memberCount: Number(trip.member_count),
      },
    });
  });

  // ---------------- TRIP CRUD ----------------

  app.get('/api/trips', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.id;
    const rows = db
      .prepare(`
        SELECT t.*, tm.role as my_role,
               (SELECT COUNT(*) FROM trip_members m WHERE m.trip_id = t.id) as member_count,
               (SELECT COALESCE(SUM(e.amount_paise), 0) FROM expenses e WHERE e.trip_id = t.id) as total_paise
        FROM trips t
        JOIN trip_members tm ON tm.trip_id = t.id
        WHERE tm.user_id = ?
        ORDER BY t.status ASC, t.start_date DESC, t.created_at DESC
      `)
      .all(userId) as Array<Record<string, unknown>>;

    const trips: Trip[] = rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      origin: String(r.origin),
      destination: String(r.destination),
      startDate: String(r.start_date),
      endDate: String(r.end_date),
      currency: String(r.currency),
      inviteCode: String(r.invite_code),
      status: r.status as 'active' | 'closed',
      isDemo: Number(r.is_demo) === 1,
      createdByUserId: String(r.created_by_user_id),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      closedAt: r.closed_at ? String(r.closed_at) : null,
      myRole: r.my_role as UserRole,
      memberCount: Number(r.member_count),
      totalExpenditurePaise: Number(r.total_paise),
    }));

    // Also load upcoming stops and recent expenses across user's trips for the Dashboard
    const recentExpensesRows = db
      .prepare(`
        SELECT e.*, t.name as trip_name, t.currency as trip_currency, u.name as paid_by_name
        FROM expenses e
        JOIN trips t ON t.id = e.trip_id
        JOIN trip_members tm_self ON tm_self.trip_id = t.id AND tm_self.user_id = ?
        JOIN trip_members tm_payer ON tm_payer.id = e.paid_by_member_id
        JOIN users u ON u.id = tm_payer.user_id
        ORDER BY e.expense_date DESC, e.created_at DESC
        LIMIT 6
      `)
      .all(userId) as Array<Record<string, unknown>>;

    const upcomingStopsRows = db
      .prepare(`
        SELECT rs.*, t.name as trip_name
        FROM route_stops rs
        JOIN trips t ON t.id = rs.trip_id
        JOIN trip_members tm_self ON tm_self.trip_id = t.id AND tm_self.user_id = ?
        WHERE t.status = 'active'
        ORDER BY rs.arrival_time ASC, rs.sort_order ASC
        LIMIT 6
      `)
      .all(userId) as Array<Record<string, unknown>>;

    res.json({
      trips,
      recentExpenses: recentExpensesRows.map((r) => ({
        id: String(r.id),
        tripId: String(r.trip_id),
        tripName: String(r.trip_name),
        currency: String(r.trip_currency),
        title: String(r.title),
        amountPaise: Number(r.amount_paise),
        category: String(r.category),
        expenseDate: String(r.expense_date),
        paidByName: String(r.paid_by_name),
      })),
      upcomingStops: upcomingStopsRows.map((r) => ({
        id: String(r.id),
        tripId: String(r.trip_id),
        tripName: String(r.trip_name),
        cityName: String(r.city_name),
        stopType: String(r.stop_type),
        travelModeFromPrev: r.travel_mode_from_prev ? String(r.travel_mode_from_prev) : null,
        arrivalTime: String(r.arrival_time || ''),
        stayDuration: String(r.stay_duration || ''),
      })),
    });
  });

  app.post('/api/trips', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const origin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
    const destination = typeof req.body?.destination === 'string' ? req.body.destination.trim() : '';
    const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : '';
    const endDate = typeof req.body?.endDate === 'string' ? req.body.endDate.trim() : '';
    const currency =
      typeof req.body?.currency === 'string' && VALID_CURRENCIES.has(req.body.currency)
        ? req.body.currency
        : 'INR';
    const initialMode: TravelMode =
      typeof req.body?.initialTravelMode === 'string' &&
      VALID_TRAVEL_MODES.has(req.body.initialTravelMode as TravelMode)
        ? (req.body.initialTravelMode as TravelMode)
        : 'train';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Trip name must be 2 to 80 characters.' });
      return;
    }
    if (origin.length < 2 || origin.length > 80 || destination.length < 2 || destination.length > 80) {
      res.status(400).json({ error: 'Origin and destination must be 2 to 80 characters.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      res.status(400).json({ error: 'Start and end dates must use YYYY-MM-DD format.' });
      return;
    }
    if (endDate < startDate) {
      res.status(400).json({ error: 'End date cannot be earlier than start date.' });
      return;
    }

    const tripId = `trip-${crypto.randomUUID()}`;
    const memberId = `mem-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    let inviteCode = generateInviteCode();
    while (db.prepare('SELECT id FROM trips WHERE invite_code = ?').get(inviteCode)) {
      inviteCode = generateInviteCode();
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(`
        INSERT INTO trips (id, name, origin, destination, start_date, end_date, currency, invite_code, status, is_demo, created_by_user_id, created_at, updated_at, closed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?, ?, NULL)
      `).run(tripId, name, origin, destination, startDate, endDate, currency, inviteCode, userId, now, now);

      // Creator is active from the start of the trip
      const joinedAt = `${startDate}T00:00:00.000Z`;
      db.prepare(`
        INSERT INTO trip_members (id, trip_id, user_id, role, status, joined_at, left_at)
        VALUES (?, ?, ?, 'admin', 'active', ?, NULL)
      `).run(memberId, tripId, userId, joinedAt);

      db.prepare(`
        INSERT INTO route_stops (id, trip_id, city_name, stop_type, sort_order, travel_mode_from_prev, arrival_time, departure_time, stay_duration, notes, created_at, updated_at)
        VALUES (?, ?, ?, 'origin', 0, NULL, ?, ?, 'Departure', 'Trip origin', ?, ?)
      `).run(
        `stop-${crypto.randomUUID()}`,
        tripId,
        origin,
        `${startDate} 08:00`,
        `${startDate} 09:00`,
        now,
        now
      );

      db.prepare(`
        INSERT INTO route_stops (id, trip_id, city_name, stop_type, sort_order, travel_mode_from_prev, arrival_time, departure_time, stay_duration, notes, created_at, updated_at)
        VALUES (?, ?, ?, 'destination', 1, ?, ?, ?, 'Final Stop', 'Trip destination', ?, ?)
      `).run(
        `stop-${crypto.randomUUID()}`,
        tripId,
        destination,
        initialMode,
        `${endDate} 12:00`,
        `${endDate} 18:00`,
        now,
        now
      );

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const trip = getTripRow(tripId);
    res.status(201).json({ trip });
  });

  app.post('/api/trips/join', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.id;
    const inviteCode =
      typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim().toUpperCase() : '';

    if (!inviteCode) {
      res.status(400).json({ error: 'Invite code is required.' });
      return;
    }

    const trip = db
      .prepare('SELECT id, status FROM trips WHERE invite_code = ?')
      .get(inviteCode) as { id: string; status: string } | undefined;

    if (!trip) {
      res.status(404).json({ error: 'Invalid invite code. No matching trip found.' });
      return;
    }

    const existing = getMembership(trip.id, userId);
    if (existing) {
      res.json({ tripId: trip.id, alreadyMember: true });
      return;
    }

    if (trip.status === 'closed') {
      res.status(400).json({ error: 'This trip has been closed by the admin and is no longer accepting new members.' });
      return;
    }

    const memberId = `mem-${crypto.randomUUID()}`;
    const joinedAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO trip_members (id, trip_id, user_id, role, status, joined_at, left_at)
      VALUES (?, ?, ?, 'member', 'active', ?, NULL)
    `).run(memberId, trip.id, userId, joinedAt);

    res.status(201).json({ tripId: trip.id, memberId, joinedAt });
  });

  app.get('/api/trips/:tripId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tripId = String(req.params.tripId);
    const membership = getMembership(tripId, req.user!.id);
    if (!membership) {
      res.status(403).json({ error: 'You are not a member of this trip.' });
      return;
    }

    const trip = getTripRow(tripId);
    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    trip.myRole = membership.role;
    const members = loadTripMembers(tripId);
    const stops = loadTripStops(tripId);
    const expenses = loadTripExpenses(tripId);

    res.json({ trip, members, stops, expenses });
  });

  app.patch('/api/trips/:tripId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tripId = String(req.params.tripId);
    const membership = getMembership(tripId, req.user!.id);
    if (!membership || membership.role !== 'admin') {
      res.status(403).json({ error: 'Only Trip Admins can modify trip settings or close/reopen the trip.' });
      return;
    }

    const existing = getTripRow(tripId);
    if (!existing) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
    const origin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : existing.origin;
    const destination =
      typeof req.body?.destination === 'string' ? req.body.destination.trim() : existing.destination;
    const startDate =
      typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : existing.startDate;
    const endDate =
      typeof req.body?.endDate === 'string' ? req.body.endDate.trim() : existing.endDate;
    const currency =
      typeof req.body?.currency === 'string' && VALID_CURRENCIES.has(req.body.currency)
        ? req.body.currency
        : existing.currency;
    const status =
      req.body?.status === 'closed' || req.body?.status === 'active'
        ? req.body.status
        : existing.status;

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Trip name must be 2 to 80 characters.' });
      return;
    }
    if (endDate < startDate) {
      res.status(400).json({ error: 'End date cannot be earlier than start date.' });
      return;
    }

    const now = new Date().toISOString();
    const closedAt =
      status === 'closed' ? existing.closedAt || now : null;

    db.prepare(`
      UPDATE trips
      SET name = ?, origin = ?, destination = ?, start_date = ?, end_date = ?, currency = ?, status = ?, updated_at = ?, closed_at = ?
      WHERE id = ?
    `).run(name, origin, destination, startDate, endDate, currency, status, now, closedAt, tripId);

    const updated = getTripRow(tripId)!;
    updated.myRole = membership.role;
    res.json({ trip: updated });
  });

  app.post('/api/trips/:tripId/reset-demo', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tripId = String(req.params.tripId);
    const membership = getMembership(tripId, req.user!.id);
    if (!membership) {
      res.status(403).json({ error: 'You are not a member of this demo trip.' });
      return;
    }

    const existing = getTripRow(tripId);
    if (!existing || !existing.isDemo || existing.id !== 'trip-rajasthan-demo') {
      res.status(400).json({ error: 'Reset is only available for the pre-filled demo trip.' });
      return;
    }

    seedDemoRajasthanTrip(true);

    const refreshedTrip = getTripRow(tripId)!;
    refreshedTrip.myRole = getMembership(tripId, req.user!.id)?.role ?? membership.role;
    res.json({
      trip: refreshedTrip,
      members: loadTripMembers(tripId),
      stops: loadTripStops(tripId),
      expenses: loadTripExpenses(tripId),
    });
  });

  app.delete('/api/trips/:tripId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tripId = String(req.params.tripId);
    const membership = getMembership(tripId, req.user!.id);
    if (!membership || membership.role !== 'admin') {
      res.status(403).json({ error: 'Only Trip Admins can delete a trip.' });
      return;
    }
    db.prepare('DELETE FROM trips WHERE id = ?').run(tripId);
    res.json({ ok: true });
  });

  // ---------------- MEMBERS MANAGEMENT ----------------

  app.post(
    '/api/trips/:tripId/members/:memberId/leave',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const memberId = String(req.params.memberId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller || caller.role !== 'admin') {
        res.status(403).json({ error: 'Only Trip Admins can mark members as left.' });
        return;
      }

      const target = db
        .prepare('SELECT id, role FROM trip_members WHERE id = ? AND trip_id = ?')
        .get(memberId, tripId) as { id: string; role: string } | undefined;
      if (!target) {
        res.status(404).json({ error: 'Member not found in this trip.' });
        return;
      }

      if (target.role === 'admin') {
        const adminCount = db
          .prepare(
            "SELECT COUNT(*) as cnt FROM trip_members WHERE trip_id = ? AND role = 'admin' AND status = 'active'"
          )
          .get(tripId) as { cnt: number };
        if (adminCount.cnt <= 1) {
          res.status(400).json({ error: 'Cannot mark the sole active Trip Admin as left.' });
          return;
        }
      }

      const leftAtRaw = typeof req.body?.leftAt === 'string' ? req.body.leftAt.trim() : '';
      const leftAt = leftAtRaw && !Number.isNaN(Date.parse(leftAtRaw))
        ? new Date(leftAtRaw).toISOString()
        : new Date().toISOString();

      db.prepare(`
        UPDATE trip_members SET status = 'left', left_at = ? WHERE id = ? AND trip_id = ?
      `).run(leftAt, memberId, tripId);

      res.json({ members: loadTripMembers(tripId) });
    }
  );

  app.post(
    '/api/trips/:tripId/members/:memberId/reactivate',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const memberId = String(req.params.memberId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller || caller.role !== 'admin') {
        res.status(403).json({ error: 'Only Trip Admins can reactivate members.' });
        return;
      }

      db.prepare(`
        UPDATE trip_members SET status = 'active', left_at = NULL WHERE id = ? AND trip_id = ?
      `).run(memberId, tripId);

      res.json({ members: loadTripMembers(tripId) });
    }
  );

  app.patch(
    '/api/trips/:tripId/members/:memberId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const memberId = String(req.params.memberId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller || caller.role !== 'admin') {
        res.status(403).json({ error: 'Only Trip Admins can update member roles or join timestamps.' });
        return;
      }

      const target = db
        .prepare('SELECT * FROM trip_members WHERE id = ? AND trip_id = ?')
        .get(memberId, tripId) as Record<string, unknown> | undefined;
      if (!target) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }

      const newRole =
        req.body?.role === 'admin' || req.body?.role === 'member'
          ? (req.body.role as UserRole)
          : (target.role as UserRole);

      if (target.role === 'admin' && newRole === 'member') {
        const adminCount = db
          .prepare(
            "SELECT COUNT(*) as cnt FROM trip_members WHERE trip_id = ? AND role = 'admin' AND status = 'active'"
          )
          .get(tripId) as { cnt: number };
        if (adminCount.cnt <= 1) {
          res.status(400).json({ error: 'Trip must retain at least one active Admin.' });
          return;
        }
      }

      const joinedAtRaw = typeof req.body?.joinedAt === 'string' ? req.body.joinedAt.trim() : '';
      const joinedAt =
        joinedAtRaw && !Number.isNaN(Date.parse(joinedAtRaw))
          ? new Date(joinedAtRaw).toISOString()
          : String(target.joined_at);

      db.prepare('UPDATE trip_members SET role = ?, joined_at = ? WHERE id = ? AND trip_id = ?').run(
        newRole,
        joinedAt,
        memberId,
        tripId
      );

      res.json({ members: loadTripMembers(tripId) });
    }
  );

  // ---------------- MULTI-STOP ROUTE PLANNER ----------------

  app.post('/api/trips/:tripId/stops', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tripId = String(req.params.tripId);
    const caller = getMembership(tripId, req.user!.id);
    if (!caller) {
      res.status(403).json({ error: 'Only trip members can edit the route.' });
      return;
    }

    const trip = getTripRow(tripId);
    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    if (trip.status === 'closed') {
      res.status(400).json({ error: 'Cannot modify route stops on a closed trip.' });
      return;
    }

    const cityName = typeof req.body?.cityName === 'string' ? req.body.cityName.trim() : '';
    const travelModeFromPrev =
      typeof req.body?.travelModeFromPrev === 'string' &&
      VALID_TRAVEL_MODES.has(req.body.travelModeFromPrev as TravelMode)
        ? (req.body.travelModeFromPrev as TravelMode)
        : 'car_cab';
    const arrivalTime = typeof req.body?.arrivalTime === 'string' ? req.body.arrivalTime.trim().slice(0, 64) : '';
    const departureTime =
      typeof req.body?.departureTime === 'string' ? req.body.departureTime.trim().slice(0, 64) : '';
    const stayDuration =
      typeof req.body?.stayDuration === 'string' ? req.body.stayDuration.trim().slice(0, 64) : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
    const insertIndex =
      typeof req.body?.insertIndex === 'number' && Number.isInteger(req.body.insertIndex)
        ? req.body.insertIndex
        : null;

    if (cityName.length < 2 || cityName.length > 80) {
      res.status(400).json({ error: 'Stop city/place name must be 2 to 80 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const stopId = `stop-${crypto.randomUUID()}`;

    db.exec('BEGIN IMMEDIATE;');
    try {
      const current = db
        .prepare('SELECT id, sort_order FROM route_stops WHERE trip_id = ? ORDER BY sort_order ASC')
        .all(tripId) as Array<{ id: string; sort_order: number }>;

      let targetOrder = current.length;
      if (insertIndex !== null) {
        targetOrder = Math.max(0, Math.min(insertIndex, current.length));
      } else if (current.length >= 2) {
        // Default: insert right before destination if user clicks "Add Intermediate Stop"
        targetOrder = current.length - 1;
      }

      // Shift stops at or after targetOrder
      db.prepare(
        'UPDATE route_stops SET sort_order = sort_order + 1 WHERE trip_id = ? AND sort_order >= ?'
      ).run(tripId, targetOrder);

      db.prepare(`
        INSERT INTO route_stops (id, trip_id, city_name, stop_type, sort_order, travel_mode_from_prev, arrival_time, departure_time, stay_duration, notes, created_at, updated_at)
        VALUES (?, ?, ?, 'intermediate', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        stopId,
        tripId,
        cityName,
        targetOrder,
        targetOrder === 0 ? null : travelModeFromPrev,
        arrivalTime,
        departureTime,
        stayDuration,
        notes,
        now,
        now
      );

      normalizeRouteStopOrder(tripId);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.status(201).json({ stops: loadTripStops(tripId) });
  });

  app.patch(
    '/api/trips/:tripId/stops/:stopId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const stopId = String(req.params.stopId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller) {
        res.status(403).json({ error: 'Only trip members can edit stops.' });
        return;
      }

      const trip = getTripRow(tripId);
      if (!trip) {
        res.status(404).json({ error: 'Trip not found.' });
        return;
      }
      if (trip.status === 'closed') {
        res.status(400).json({ error: 'Cannot edit stops on a closed trip.' });
        return;
      }

      const existing = db
        .prepare('SELECT * FROM route_stops WHERE id = ? AND trip_id = ?')
        .get(stopId, tripId) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Route stop not found.' });
        return;
      }

      const cityName =
        typeof req.body?.cityName === 'string'
          ? req.body.cityName.trim()
          : String(existing.city_name);
      if (cityName.length < 2 || cityName.length > 80) {
        res.status(400).json({ error: 'Stop city name must be 2 to 80 characters.' });
        return;
      }

      const travelModeFromPrev =
        Number(existing.sort_order) === 0
          ? null
          : typeof req.body?.travelModeFromPrev === 'string' &&
              VALID_TRAVEL_MODES.has(req.body.travelModeFromPrev as TravelMode)
            ? req.body.travelModeFromPrev
            : existing.travel_mode_from_prev
              ? String(existing.travel_mode_from_prev)
              : 'car_cab';

      const arrivalTime =
        typeof req.body?.arrivalTime === 'string'
          ? req.body.arrivalTime.trim().slice(0, 64)
          : String(existing.arrival_time || '');
      const departureTime =
        typeof req.body?.departureTime === 'string'
          ? req.body.departureTime.trim().slice(0, 64)
          : String(existing.departure_time || '');
      const stayDuration =
        typeof req.body?.stayDuration === 'string'
          ? req.body.stayDuration.trim().slice(0, 64)
          : String(existing.stay_duration || '');
      const notes =
        typeof req.body?.notes === 'string'
          ? req.body.notes.trim().slice(0, 400)
          : String(existing.notes || '');

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE route_stops
        SET city_name = ?, travel_mode_from_prev = ?, arrival_time = ?, departure_time = ?, stay_duration = ?, notes = ?, updated_at = ?
        WHERE id = ? AND trip_id = ?
      `).run(
        cityName,
        travelModeFromPrev,
        arrivalTime,
        departureTime,
        stayDuration,
        notes,
        now,
        stopId,
        tripId
      );

      res.json({ stops: loadTripStops(tripId) });
    }
  );

  app.delete(
    '/api/trips/:tripId/stops/:stopId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const stopId = String(req.params.stopId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller) {
        res.status(403).json({ error: 'Only trip members can delete stops.' });
        return;
      }

      const trip = getTripRow(tripId);
      if (!trip) {
        res.status(404).json({ error: 'Trip not found.' });
        return;
      }
      if (trip.status === 'closed') {
        res.status(400).json({ error: 'Cannot delete stops on a closed trip.' });
        return;
      }

      const countRow = db
        .prepare('SELECT COUNT(*) as cnt FROM route_stops WHERE trip_id = ?')
        .get(tripId) as { cnt: number };
      if (countRow.cnt <= 2) {
        res.status(400).json({ error: 'A route must keep at least an origin and a destination stop.' });
        return;
      }

      db.exec('BEGIN IMMEDIATE;');
      try {
        db.prepare('DELETE FROM route_stops WHERE id = ? AND trip_id = ?').run(stopId, tripId);
        normalizeRouteStopOrder(tripId);
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      res.json({ stops: loadTripStops(tripId) });
    }
  );

  app.post(
    '/api/trips/:tripId/stops/reorder',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller) {
        res.status(403).json({ error: 'Only trip members can reorder stops.' });
        return;
      }

      const trip = getTripRow(tripId);
      if (!trip) {
        res.status(404).json({ error: 'Trip not found.' });
        return;
      }
      if (trip.status === 'closed') {
        res.status(400).json({ error: 'Cannot reorder stops on a closed trip.' });
        return;
      }

      const orderedStopIds: unknown = req.body?.orderedStopIds;
      if (!Array.isArray(orderedStopIds) || orderedStopIds.length === 0) {
        res.status(400).json({ error: 'orderedStopIds array is required.' });
        return;
      }

      db.exec('BEGIN IMMEDIATE;');
      try {
        const existingRows = db
          .prepare('SELECT id FROM route_stops WHERE trip_id = ?')
          .all(tripId) as Array<{ id: string }>;
        const existingSet = new Set(existingRows.map((r) => r.id));

        if (
          orderedStopIds.length !== existingSet.size ||
          orderedStopIds.some((id) => typeof id !== 'string' || !existingSet.has(id))
        ) {
          db.exec('ROLLBACK;');
          res.status(400).json({ error: 'Stop list changed concurrently. Refresh and try again.' });
          return;
        }

        const updateOrder = db.prepare(
          'UPDATE route_stops SET sort_order = ? WHERE id = ? AND trip_id = ?'
        );
        orderedStopIds.forEach((id, idx) => {
          updateOrder.run(idx, id as string, tripId);
        });
        normalizeRouteStopOrder(tripId);
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      res.json({ stops: loadTripStops(tripId) });
    }
  );

  // ---------------- EXPENSE TRACKING ----------------

  function buildValidatedSplits(
    tripId: string,
    callerRole: UserRole,
    body: Record<string, unknown>,
    expenseDate: string,
    amountPaise: number
  ): { splits: ExpenseSplit[]; splitType: 'equal' | 'exact' } {
    const members = loadTripMembers(tripId);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    const paidByMemberId = typeof body.paidByMemberId === 'string' ? body.paidByMemberId : '';
    if (!memberMap.has(paidByMemberId)) {
      throw new Error('Selected payer is not a member of this trip.');
    }

    const splitType = body.splitType === 'exact' ? 'exact' : 'equal';
    const explicitSet = new Set<string>(
      Array.isArray(body.explicitIncludedMemberIds)
        ? body.explicitIncludedMemberIds.filter((id): id is string => typeof id === 'string')
        : []
    );

    let splits: ExpenseSplit[];
    if (splitType === 'equal') {
      const participantIds = Array.isArray(body.participantMemberIds)
        ? body.participantMemberIds.filter((id): id is string => typeof id === 'string')
        : [];
      if (participantIds.length === 0) {
        throw new Error('Select at least one participant for the expense.');
      }
      for (const pid of participantIds) {
        if (!memberMap.has(pid)) {
          throw new Error('All split participants must belong to this trip.');
        }
      }
      splits = computeEqualSplit(amountPaise, participantIds).map((s) => ({
        ...s,
        explicitIncluded: explicitSet.has(s.memberId),
      }));
    } else {
      const rawSplits = Array.isArray(body.exactSplits) ? body.exactSplits : [];
      const mapped = rawSplits
        .filter(
          (item): item is { memberId: string; amountPaise: number; explicitIncluded?: boolean } =>
            Boolean(item) &&
            typeof item.memberId === 'string' &&
            typeof item.amountPaise === 'number'
        )
        .map((item) => {
          if (!memberMap.has(item.memberId)) {
            throw new Error('All split participants must belong to this trip.');
          }
          return {
            memberId: item.memberId,
            amountPaise: Math.round(item.amountPaise),
            explicitIncluded: Boolean(item.explicitIncluded) || explicitSet.has(item.memberId),
          };
        });
      splits = validateExactSplits(amountPaise, mapped);
    }

    // Late joiner / early leaver guard:
    // If a split includes a member who is ineligible on expenseDate, only Trip Admin may explicitly include them.
    for (const s of splits) {
      const m = memberMap.get(s.memberId)!;
      const eligibility = getMemberEligibility(m, expenseDate);
      if (!eligibility.eligible) {
        if (callerRole !== 'admin') {
          throw new Error(
            `${m.name} (${eligibility.reason === 'late_joiner' ? 'joined after this expense' : 'left before this expense'}) can only be explicitly included by a Trip Admin.`
          );
        }
        if (!s.explicitIncluded) {
          s.explicitIncluded = true;
        }
      }
    }

    return { splits, splitType };
  }

  app.post(
    '/api/trips/:tripId/expenses',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller) {
        res.status(403).json({ error: 'Only trip members can add expenses.' });
        return;
      }

      const trip = getTripRow(tripId);
      if (!trip) {
        res.status(404).json({ error: 'Trip not found.' });
        return;
      }
      if (trip.status === 'closed') {
        res.status(400).json({ error: 'Cannot add expenses to a closed trip.' });
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const amountPaise = Number(req.body?.amountPaise);
      const category =
        typeof req.body?.category === 'string' &&
        VALID_CATEGORIES.has(req.body.category as ExpenseCategory)
          ? (req.body.category as ExpenseCategory)
          : 'Other';
      const expenseDate =
        typeof req.body?.expenseDate === 'string' ? req.body.expenseDate.trim() : '';
      const paidByMemberId =
        typeof req.body?.paidByMemberId === 'string' ? req.body.paidByMemberId : '';
      const isFixedAdvance = Boolean(req.body?.isFixedAdvance);
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';

      if (title.length < 2 || title.length > 100) {
        res.status(400).json({ error: 'Expense title must be 2 to 100 characters.' });
        return;
      }
      if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > 1_000_000_000) {
        res.status(400).json({ error: 'Expense amount must be a positive amount.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}/.test(expenseDate) || Number.isNaN(Date.parse(expenseDate))) {
        res.status(400).json({ error: 'Valid expense date is required.' });
        return;
      }

      let validated: { splits: ExpenseSplit[]; splitType: 'equal' | 'exact' };
      try {
        validated = buildValidatedSplits(
          tripId,
          caller.role,
          req.body as Record<string, unknown>,
          expenseDate,
          amountPaise
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid split configuration.';
        const status = msg.includes('Only a Trip Admin') || msg.includes('by a Trip Admin') ? 403 : 400;
        res.status(status).json({ error: msg });
        return;
      }

      const expenseId = `exp-${crypto.randomUUID()}`;
      const now = new Date().toISOString();

      db.exec('BEGIN IMMEDIATE;');
      try {
        db.prepare(`
          INSERT INTO expenses (id, trip_id, title, amount_paise, category, expense_date, paid_by_member_id, split_type, is_fixed_advance, notes, created_by_user_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          expenseId,
          tripId,
          title,
          amountPaise,
          category,
          expenseDate,
          paidByMemberId,
          validated.splitType,
          isFixedAdvance ? 1 : 0,
          notes,
          req.user!.id,
          now,
          now
        );

        const insertSplit = db.prepare(`
          INSERT INTO expense_splits (id, expense_id, member_id, amount_paise, explicit_included)
          VALUES (?, ?, ?, ?, ?)
        `);
        for (const s of validated.splits) {
          insertSplit.run(
            crypto.randomUUID(),
            expenseId,
            s.memberId,
            s.amountPaise,
            s.explicitIncluded ? 1 : 0
          );
        }

        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      res.status(201).json({ expenses: loadTripExpenses(tripId) });
    }
  );

  app.patch(
    '/api/trips/:tripId/expenses/:expenseId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const expenseId = String(req.params.expenseId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller) {
        res.status(403).json({ error: 'Only trip members can edit expenses.' });
        return;
      }

      const trip = getTripRow(tripId);
      if (!trip) {
        res.status(404).json({ error: 'Trip not found.' });
        return;
      }
      if (trip.status === 'closed') {
        res.status(400).json({ error: 'Cannot edit expenses on a closed trip.' });
        return;
      }

      const existing = db
        .prepare('SELECT * FROM expenses WHERE id = ? AND trip_id = ?')
        .get(expenseId, tripId) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Expense not found.' });
        return;
      }

      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim() : String(existing.title);
      const amountPaise =
        req.body?.amountPaise !== undefined
          ? Number(req.body.amountPaise)
          : Number(existing.amount_paise);
      const category =
        typeof req.body?.category === 'string' &&
        VALID_CATEGORIES.has(req.body.category as ExpenseCategory)
          ? (req.body.category as ExpenseCategory)
          : (existing.category as ExpenseCategory);
      const expenseDate =
        typeof req.body?.expenseDate === 'string'
          ? req.body.expenseDate.trim()
          : String(existing.expense_date);
      const paidByMemberId =
        typeof req.body?.paidByMemberId === 'string'
          ? req.body.paidByMemberId
          : String(existing.paid_by_member_id);
      const isFixedAdvance =
        req.body?.isFixedAdvance !== undefined
          ? Boolean(req.body.isFixedAdvance)
          : Number(existing.is_fixed_advance) === 1;
      const notes =
        typeof req.body?.notes === 'string'
          ? req.body.notes.trim().slice(0, 400)
          : String(existing.notes || '');

      if (title.length < 2 || title.length > 100) {
        res.status(400).json({ error: 'Expense title must be 2 to 100 characters.' });
        return;
      }
      if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > 1_000_000_000) {
        res.status(400).json({ error: 'Expense amount must be a positive amount.' });
        return;
      }

      let validated: { splits: ExpenseSplit[]; splitType: 'equal' | 'exact' };
      try {
        validated = buildValidatedSplits(
          tripId,
          caller.role,
          { ...req.body, paidByMemberId },
          expenseDate,
          amountPaise
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid split configuration.';
        const status = msg.includes('by a Trip Admin') ? 403 : 400;
        res.status(status).json({ error: msg });
        return;
      }

      const now = new Date().toISOString();
      db.exec('BEGIN IMMEDIATE;');
      try {
        db.prepare(`
          UPDATE expenses
          SET title = ?, amount_paise = ?, category = ?, expense_date = ?, paid_by_member_id = ?, split_type = ?, is_fixed_advance = ?, notes = ?, updated_at = ?
          WHERE id = ? AND trip_id = ?
        `).run(
          title,
          amountPaise,
          category,
          expenseDate,
          paidByMemberId,
          validated.splitType,
          isFixedAdvance ? 1 : 0,
          notes,
          now,
          expenseId,
          tripId
        );

        db.prepare('DELETE FROM expense_splits WHERE expense_id = ?').run(expenseId);
        const insertSplit = db.prepare(`
          INSERT INTO expense_splits (id, expense_id, member_id, amount_paise, explicit_included)
          VALUES (?, ?, ?, ?, ?)
        `);
        for (const s of validated.splits) {
          insertSplit.run(
            crypto.randomUUID(),
            expenseId,
            s.memberId,
            s.amountPaise,
            s.explicitIncluded ? 1 : 0
          );
        }

        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      res.json({ expenses: loadTripExpenses(tripId) });
    }
  );

  app.delete(
    '/api/trips/:tripId/expenses/:expenseId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const tripId = String(req.params.tripId);
      const expenseId = String(req.params.expenseId);
      const caller = getMembership(tripId, req.user!.id);
      if (!caller) {
        res.status(403).json({ error: 'Only trip members can delete expenses.' });
        return;
      }

      const trip = getTripRow(tripId);
      if (!trip) {
        res.status(404).json({ error: 'Trip not found.' });
        return;
      }
      if (trip.status === 'closed') {
        res.status(400).json({ error: 'Cannot delete expenses on a closed trip.' });
        return;
      }

      const existing = db
        .prepare('SELECT created_by_user_id FROM expenses WHERE id = ? AND trip_id = ?')
        .get(expenseId, tripId) as { created_by_user_id: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Expense not found.' });
        return;
      }

      if (caller.role !== 'admin' && existing.created_by_user_id !== req.user!.id) {
        res.status(403).json({ error: 'Only the expense creator or a Trip Admin can delete this expense.' });
        return;
      }

      db.prepare('DELETE FROM expenses WHERE id = ? AND trip_id = ?').run(expenseId, tripId);
      res.json({ expenses: loadTripExpenses(tripId) });
    }
  );

  // ---------------- VITE / STATIC SERVING ----------------

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripSplit server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TripSplit server:', err);
  process.exit(1);
});
