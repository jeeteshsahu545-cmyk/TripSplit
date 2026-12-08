import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Lock,
  Mail,
  Route,
  ShieldCheck,
  TrendingUp,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api, type TripPreview } from '../api/client';
import type { User } from '../types';

interface AuthViewProps {
  onAuthenticated: (user: User, openDemoTripImmediately?: boolean) => void;
  invitePreview: TripPreview | null;
  pendingInviteCode: string | null;
}

const DEMO_ACCOUNTS = [
  {
    email: 'aman@tripsplit.demo',
    name: 'Aman',
    initials: 'AM',
    color: '#0F2547',
    roleLabel: 'Admin · Day 1',
  },
  {
    email: 'riya@tripsplit.demo',
    name: 'Riya',
    initials: 'RI',
    color: '#EA580C',
    roleLabel: 'Member · Day 1',
  },
  {
    email: 'karan@tripsplit.demo',
    name: 'Karan',
    initials: 'KA',
    color: '#0D9488',
    roleLabel: 'Member · Day 1',
  },
  {
    email: 'neha@tripsplit.demo',
    name: 'Neha',
    initials: 'NE',
    color: '#2563EB',
    roleLabel: 'Late Joiner · Day 4',
  },
];

export function AuthView({
  onAuthenticated,
  invitePreview,
  pendingInviteCode,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'signup'
          ? await api.signup({ name, email, password, upiId })
          : await api.login({ email, password });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoEmail: string, openDemoImmediately = false) {
    setError(null);
    setDemoLoadingEmail(demoEmail);
    try {
      const res = await api.demoLogin(demoEmail);
      onAuthenticated(res.user, openDemoImmediately);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign into demo account.');
    } finally {
      setDemoLoadingEmail(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-[#0F2547]"
          >
            <span className="w-8 h-8 rounded-lg bg-[#0F2547] flex items-center justify-center text-white">
              <Compass className="w-4 h-4 text-[#F97316]" />
            </span>
            TripSplit
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Landing navigation"
          >
            <a
              href="#features"
              className="hover:text-[#0F2547] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="hover:text-[#0F2547] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#demo-access"
              className="hover:text-[#0F2547] transition-colors whitespace-nowrap shrink-0"
            >
              Rajasthan Demo
            </a>
            <a
              href="#auth-card"
              className="hover:text-[#0F2547] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </a>
          </nav>

          <button
            type="button"
            onClick={() => handleDemoLogin('aman@tripsplit.demo', true)}
            disabled={Boolean(demoLoadingEmail)}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            Open Demo Trip
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="lg:col-span-7 space-y-6"
            >
              {invitePreview && (
                <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#EA580C]">
                    Trip Invitation · Code {invitePreview.inviteCode}
                  </p>
                  <h2 className="text-xl font-bold text-[#0F2547] mt-1">
                    Join {invitePreview.name}
                  </h2>
                  <p className="text-sm text-slate-700 mt-1">
                    {invitePreview.origin} to {invitePreview.destination} ·{' '}
                    {invitePreview.startDate} to {invitePreview.endDate} ·{' '}
                    {invitePreview.memberCount} active members
                  </p>
                  <p className="text-xs text-slate-600 mt-2">
                    Sign in or create an account on the right to join this trip and record your join timestamp automatically.
                  </p>
                </div>
              )}

              {!invitePreview && pendingInviteCode && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
                  Sign in or create an account to join trip code{' '}
                  <span className="font-mono-num font-semibold text-[#0F2547]">
                    {pendingInviteCode}
                  </span>
                  .
                </div>
              )}

              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-wide text-[#EA580C]">
                  Collaborative Group Travel &amp; Settlement Platform
                </p>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0F2547] leading-[1.12]">
                  Plan multi-stop trips and settle every rupee fairly.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
                  Build shared itineraries across trains, cabs, and flights, track expenses with
                  automatic late-joiner and early-leaver fairness, and generate a minimal
                  settlement plan in one click.
                </p>
              </div>

              {/* Quantitative Proof Strip */}
              <div className="grid grid-cols-3 gap-4 pt-2 max-w-xl border-t border-slate-100">
                <div>
                  <div className="text-xl sm:text-2xl font-bold font-mono-num text-[#0F2547]">
                    0.00
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Paise rounding drift
                  </div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-bold font-mono-num text-[#0F2547]">
                    6 Modes
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Train, cab, bus, flight &amp; more
                  </div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-bold font-mono-num text-[#EA580C]">
                    Min-Flow
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Circular debt simplification
                  </div>
                </div>
              </div>

              {/* Instant Rajasthan Demo Access */}
              <div
                id="demo-access"
                className="bg-[#0F2547] text-white rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold">
                        Rajasthan Trip · Judge Demo Access
                      </h2>
                      <span className="text-[11px] font-bold tracking-wide text-orange-300">
                        DEMO DATA
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Delhi → Jaipur (Train) → Ajmer (Cab) → Pushkar (Bus) → Udaipur (Bus) · Code{' '}
                      <span className="font-mono-num text-orange-300 font-semibold">
                        RAJ2026
                      </span>
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleDemoLogin(acc.email, false)}
                      disabled={Boolean(demoLoadingEmail)}
                      className="text-left bg-white/10 hover:bg-white/15 border border-white/15 rounded-lg p-3.5 transition-colors disabled:opacity-60 group flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white border border-white/25 shrink-0"
                          style={{ backgroundColor: acc.color }}
                        >
                          {acc.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {acc.name}
                          </div>
                          <div className="text-[11px] text-orange-300 truncate">
                            {acc.roleLabel}
                          </div>
                        </div>
                      </div>
                      <div className="text-xs text-slate-300 inline-flex items-center gap-1 group-hover:text-white shrink-0">
                        {demoLoadingEmail === acc.email ? 'Opening...' : 'Sign in'}
                        <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>

            {/* Auth Card */}
            <motion.section
              id="auth-card"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.05 }}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-sm"
            >
              <div className="mb-5">
                <h2 className="text-lg font-bold text-[#0F2547]">
                  {mode === 'login' ? 'Welcome back' : 'Create your TripSplit account'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Sign in to access your trips, routes, and live balances.'
                    : 'Join a group itinerary or start planning a new multi-stop trip.'}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-[#0F2547] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2547]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-sm font-semibold rounded-md transition-colors ${
                    mode === 'signup'
                      ? 'bg-white text-[#0F2547] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2547]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={60}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Mehta"
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316] focus:border-transparent"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316] focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316] focus:border-transparent"
                    />
                  </div>
                </div>

                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-upi"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      UPI ID (Optional, for settlements)
                    </label>
                    <input
                      id="auth-upi"
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="e.g. aarav@upi"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316] focus:border-transparent"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#0F2547] hover:bg-[#173463] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
                >
                  {loading
                    ? mode === 'signup'
                      ? 'Creating account...'
                      : 'Signing in...'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                </button>
              </form>
            </motion.section>
          </div>
        </section>

        {/* Product Capabilities Showcase */}
        <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F2547] tracking-tight">
              Built for real multi-city trips, not simple IOUs.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Every edge case from real group travel is modeled cleanly in shared trip workspaces.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center">
                <Route className="w-5 h-5 text-[#F97316]" />
              </div>
              <h3 className="text-base font-bold text-[#0F2547]">
                01. Multi-Stop Route Planner
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Add unlimited intermediate stops, insert a stopover between any two cities mid-trip,
                and assign separate travel modes (Train, Cab, Bus, Flight, Bike, Walk) per segment.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#F97316]" />
              </div>
              <h3 className="text-base font-bold text-[#0F2547]">
                02. Late-Joiner &amp; Early-Leaver Logic
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Join timestamps and leave dates govern default expense eligibility. Friends joining
                on Day 4 never pay for Day 1 hotel bookings unless explicitly included by the Admin.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center">
                <Wallet className="w-5 h-5 text-[#F97316]" />
              </div>
              <h3 className="text-base font-bold text-[#0F2547]">
                03. Deterministic Integer Settlement
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                All splits compute in integer paise so uneven amounts sum accurately, while circular
                debts cancel out to produce the fewest possible settlement transfers.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works Visual Walkthrough */}
        <section
          id="workflow"
          className="bg-white border-t border-slate-200 py-14"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-4">
              <h2 className="text-2xl font-bold text-[#0F2547] tracking-tight">
                From messy group chats to one clean ledger.
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Follow the pre-filled Rajasthan Trip demo scenario live to see how multi-stop
                travel modes, Day 4 late joiners, and exact splits settle automatically.
              </p>
              <ul className="space-y-2.5 text-sm text-slate-700 pt-1">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F97316] mt-0.5 shrink-0" />
                  <span>
                    Invite collaborators via shareable link or 7-character code with automatic join
                    timestamps.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F97316] mt-0.5 shrink-0" />
                  <span>
                    Record advance fixed bookings, equal splits, and exact custom shares in seconds.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F97316] mt-0.5 shrink-0" />
                  <span>
                    Close the trip for an interactive category breakdown, daily trend, and copyable
                    settlement summary.
                  </span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-6 bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-xs font-semibold text-[#EA580C]">
                    DEMO DATA · Invite Code RAJ2026
                  </div>
                  <div className="text-base font-bold text-[#0F2547]">
                    Rajasthan Trip
                  </div>
                </div>
                <TrendingUp className="w-5 h-5 text-[#0F2547]" />
              </div>

              {/* Clean route & mode preview */}
              <div className="overflow-x-auto py-1">
                <div className="flex items-center justify-between gap-1.5 min-w-[460px] text-xs font-semibold text-[#0F2547]">
                  {[
                    { city: 'Delhi', mode: null },
                    { city: 'Jaipur', mode: 'Train' },
                    { city: 'Ajmer', mode: 'Cab' },
                    { city: 'Pushkar', mode: 'Bus' },
                    { city: 'Udaipur', mode: 'Bus' },
                  ].map((stop) => (
                    <div key={stop.city} className="flex items-center gap-1.5">
                      {stop.mode && (
                        <span className="text-[10px] font-medium text-slate-500 px-1">
                          — {stop.mode} →
                        </span>
                      )}
                      <span className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                        {stop.city}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Total Trip Spend</div>
                  <div className="text-lg font-bold font-mono-num text-[#0F2547] mt-0.5">
                    ₹12,600.00
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Simplified Transfers</div>
                  <div className="text-lg font-bold font-mono-num text-[#EA580C] mt-0.5">
                    3 Payments
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0F2547] text-slate-300 py-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="font-semibold text-white">
            TripSplit · Collaborative Group Trip Planner &amp; Expense Settlement
          </div>
          <div className="text-slate-400">
            Deterministic paise accounting · Role-based group controls
          </div>
        </div>
      </footer>
    </div>
  );
}
