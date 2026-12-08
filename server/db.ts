import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { computeEqualSplit } from '../src/utils/finance';

const DATA_DIR = process.env.TRIPSPLIT_DB_DIR
  ? path.resolve(process.env.TRIPSPLIT_DB_DIR)
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'tripsplit.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    phone TEXT DEFAULT '',
    upi_id TEXT DEFAULT '',
    avatar_color TEXT NOT NULL DEFAULT '#0F2547',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    invite_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_by_user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    closed_at TEXT,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS trip_members (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    status TEXT NOT NULL DEFAULT 'active',
    joined_at TEXT NOT NULL,
    left_at TEXT,
    UNIQUE(trip_id, user_id),
    FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS route_stops (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL,
    city_name TEXT NOT NULL,
    stop_type TEXT NOT NULL DEFAULT 'intermediate',
    sort_order INTEGER NOT NULL,
    travel_mode_from_prev TEXT,
    arrival_time TEXT DEFAULT '',
    departure_time TEXT DEFAULT '',
    stay_duration TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    category TEXT NOT NULL,
    expense_date TEXT NOT NULL,
    paid_by_member_id TEXT NOT NULL,
    split_type TEXT NOT NULL DEFAULT 'equal',
    is_fixed_advance INTEGER NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    created_by_user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
    FOREIGN KEY (paid_by_member_id) REFERENCES trip_members(id),
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS expense_splits (
    id TEXT PRIMARY KEY,
    expense_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    explicit_included INTEGER NOT NULL DEFAULT 0,
    UNIQUE(expense_id, member_id),
    FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES trip_members(id) ON DELETE CASCADE
  );
`);

// Safe schema migration for existing SQLite databases created before trips.is_demo existed
const tripColumns = db.prepare('PRAGMA table_info(trips)').all() as Array<{ name: string }>;
if (!tripColumns.some((col) => col.name === 'is_demo')) {
  db.exec('ALTER TABLE trips ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function seedDemoRajasthanTrip(forceReset = false): void {
  const tripId = 'trip-rajasthan-demo';
  const existingTrip = db
    .prepare('SELECT id, name, origin, is_demo FROM trips WHERE id = ? OR invite_code = ?')
    .get(tripId, 'RAJ2026') as
    | { id: string; name: string; origin: string; is_demo: number }
    | undefined;

  if (
    existingTrip &&
    !forceReset &&
    existingTrip.name === 'Rajasthan Trip' &&
    existingTrip.origin === 'Delhi' &&
    Number(existingTrip.is_demo) === 1
  ) {
    return;
  }

  const now = '2026-12-01T08:00:00.000Z';
  const demoUsers = [
    {
      id: 'user-aman',
      name: 'Aman',
      email: 'aman@tripsplit.demo',
      upiId: 'aman@upi',
      avatarColor: '#0F2547',
    },
    {
      id: 'user-riya',
      name: 'Riya',
      email: 'riya@tripsplit.demo',
      upiId: 'riya@upi',
      avatarColor: '#EA580C',
    },
    {
      id: 'user-karan',
      name: 'Karan',
      email: 'karan@tripsplit.demo',
      upiId: 'karan@upi',
      avatarColor: '#0D9488',
    },
    {
      id: 'user-neha',
      name: 'Neha',
      email: 'neha@tripsplit.demo',
      upiId: 'neha@upi',
      avatarColor: '#2563EB',
    },
  ];

  // Deterministic demo password hash for pre-filled demo accounts only
  const demoHash = hashPassword('TripSplitDemo#2026');

  db.exec('BEGIN IMMEDIATE;');
  try {
    const upsertDemoUser = db.prepare(`
      INSERT INTO users (id, name, email, password_hash, phone, upi_id, avatar_color, is_demo, created_at)
      VALUES (?, ?, ?, ?, '', ?, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        email = excluded.email,
        upi_id = excluded.upi_id,
        avatar_color = excluded.avatar_color,
        is_demo = 1
    `);
    for (const u of demoUsers) {
      upsertDemoUser.run(u.id, u.name, u.email, demoHash, u.upiId, u.avatarColor, now);
    }

    // Only reset the dedicated demo trip record; real user trips are never touched.
    db.prepare('DELETE FROM trips WHERE id = ? OR (invite_code = ? AND is_demo = 1)').run(
      tripId,
      'RAJ2026'
    );
    if (existingTrip && existingTrip.id !== tripId) {
      db.prepare('DELETE FROM trips WHERE id = ?').run(existingTrip.id);
    }

    db.prepare(`
      INSERT INTO trips (id, name, origin, destination, start_date, end_date, currency, invite_code, status, is_demo, created_by_user_id, created_at, updated_at, closed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?, ?, NULL)
    `).run(
      tripId,
      'Rajasthan Trip',
      'Delhi',
      'Udaipur',
      '2026-12-01',
      '2026-12-06',
      'INR',
      'RAJ2026',
      'user-aman',
      now,
      now
    );

    const members = [
      { id: 'mem-aman', userId: 'user-aman', role: 'admin', joinedAt: '2026-12-01T08:00:00.000Z' },
      { id: 'mem-riya', userId: 'user-riya', role: 'member', joinedAt: '2026-12-01T08:15:00.000Z' },
      { id: 'mem-karan', userId: 'user-karan', role: 'member', joinedAt: '2026-12-01T08:30:00.000Z' },
      { id: 'mem-neha', userId: 'user-neha', role: 'member', joinedAt: '2026-12-04T09:30:00.000Z' },
    ];
    const insertMember = db.prepare(`
      INSERT INTO trip_members (id, trip_id, user_id, role, status, joined_at, left_at)
      VALUES (?, ?, ?, ?, 'active', ?, NULL)
    `);
    for (const m of members) {
      insertMember.run(m.id, tripId, m.userId, m.role, m.joinedAt);
    }

    const stops = [
      {
        id: 'stop-delhi',
        cityName: 'Delhi',
        stopType: 'origin',
        sortOrder: 0,
        travelModeFromPrev: null,
        arrivalTime: '2026-12-01 05:45',
        departureTime: '2026-12-01 06:10',
        stayDuration: 'Origin Hub',
        notes: 'Board early morning Train from Delhi to Jaipur.',
      },
      {
        id: 'stop-jaipur',
        cityName: 'Jaipur',
        stopType: 'intermediate',
        sortOrder: 1,
        travelModeFromPrev: 'train',
        arrivalTime: '2026-12-01 10:45',
        departureTime: '2026-12-03 09:00',
        stayDuration: '2 nights',
        notes: 'Jaipur hotel stay (₹9,000) & Day 2 dinner (₹2,400) shared by Aman, Riya, and Karan.',
      },
      {
        id: 'stop-ajmer',
        cityName: 'Ajmer',
        stopType: 'intermediate',
        sortOrder: 2,
        travelModeFromPrev: 'car_cab',
        arrivalTime: '2026-12-03 11:30',
        departureTime: '2026-12-03 15:30',
        stayDuration: '4 hours',
        notes: 'Cab stopover from Jaipur to Ajmer before heading onward by bus.',
      },
      {
        id: 'stop-pushkar',
        cityName: 'Pushkar',
        stopType: 'intermediate',
        sortOrder: 3,
        travelModeFromPrev: 'bus',
        arrivalTime: '2026-12-03 16:30',
        departureTime: '2026-12-05 08:30',
        stayDuration: '2 nights',
        notes: 'Bus from Ajmer to Pushkar. Neha joins on Day 4; ₹1,200 scooter rental shared by all four.',
      },
      {
        id: 'stop-udaipur',
        cityName: 'Udaipur',
        stopType: 'destination',
        sortOrder: 4,
        travelModeFromPrev: 'bus',
        arrivalTime: '2026-12-05 14:30',
        departureTime: '2026-12-06 19:00',
        stayDuration: '1 night',
        notes: 'Bus from Pushkar to Udaipur for the final destination leg.',
      },
    ];
    const insertStop = db.prepare(`
      INSERT INTO route_stops (id, trip_id, city_name, stop_type, sort_order, travel_mode_from_prev, arrival_time, departure_time, stay_duration, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of stops) {
      insertStop.run(
        s.id,
        tripId,
        s.cityName,
        s.stopType,
        s.sortOrder,
        s.travelModeFromPrev,
        s.arrivalTime,
        s.departureTime,
        s.stayDuration,
        s.notes,
        now,
        now
      );
    }

    const demoExpenses = [
      {
        id: 'exp-1',
        title: 'Jaipur Hotel Booking',
        amountPaise: 900000,
        category: 'Stay',
        expenseDate: '2026-12-01',
        paidBy: 'mem-aman',
        splitType: 'equal' as const,
        isFixedAdvance: 1,
        notes: 'DEMO DATA: Paid by Aman, shared by Aman, Riya, and Karan (Neha joined Day 4, excluded).',
        createdBy: 'user-aman',
        splits: computeEqualSplit(900000, ['mem-aman', 'mem-riya', 'mem-karan']),
      },
      {
        id: 'exp-2',
        title: 'Day 2 Dinner',
        amountPaise: 240000,
        category: 'Food',
        expenseDate: '2026-12-02',
        paidBy: 'mem-riya',
        splitType: 'equal' as const,
        isFixedAdvance: 0,
        notes: 'DEMO DATA: Paid by Riya on Day 2, shared by Aman, Riya, and Karan (Neha excluded).',
        createdBy: 'user-riya',
        splits: computeEqualSplit(240000, ['mem-aman', 'mem-riya', 'mem-karan']),
      },
      {
        id: 'exp-3',
        title: 'Pushkar Scooter Rental',
        amountPaise: 120000,
        category: 'Transport',
        expenseDate: '2026-12-04',
        paidBy: 'mem-karan',
        splitType: 'equal' as const,
        isFixedAdvance: 0,
        notes: 'DEMO DATA: Paid by Karan on Day 4, shared equally among Aman, Riya, Karan, and Neha.',
        createdBy: 'user-karan',
        splits: computeEqualSplit(120000, ['mem-aman', 'mem-riya', 'mem-karan', 'mem-neha']),
      },
    ];

    const insertExpense = db.prepare(`
      INSERT INTO expenses (id, trip_id, title, amount_paise, category, expense_date, paid_by_member_id, split_type, is_fixed_advance, notes, created_by_user_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertSplit = db.prepare(`
      INSERT INTO expense_splits (id, expense_id, member_id, amount_paise, explicit_included)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const exp of demoExpenses) {
      insertExpense.run(
        exp.id,
        tripId,
        exp.title,
        exp.amountPaise,
        exp.category,
        exp.expenseDate,
        exp.paidBy,
        exp.splitType,
        exp.isFixedAdvance,
        exp.notes,
        exp.createdBy,
        now,
        now
      );
      for (const s of exp.splits) {
        insertSplit.run(
          crypto.randomUUID(),
          exp.id,
          s.memberId,
          s.amountPaise,
          s.explicitIncluded ? 1 : 0
        );
      }
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

seedDemoRajasthanTrip();
