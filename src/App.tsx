import { useCallback, useEffect, useState } from 'react';
import {
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  X,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { api, type DashboardPayload, type TripPreview } from './api/client';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { ProfileModal } from './components/ProfileModal';
import { TripWorkspace } from './components/TripWorkspace';
import type { TripDetails, User } from './types';

function readJoinCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const queryCode = params.get('join')?.trim().toUpperCase();
    if (queryCode) return queryCode;
    const match = window.location.pathname.match(/^\/join\/([A-Za-z0-9]+)\/?$/);
    return match ? match[1].toUpperCase() : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    readJoinCodeFromUrl()
  );
  const [invitePreview, setInvitePreview] = useState<TripPreview | null>(null);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [tripDetails, setTripDetails] = useState<TripDetails | null>(null);
  const [tripLoading, setTripLoading] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const res = await api.getDashboard();
      setDashboard(res);
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Failed to load trips.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadTrip = useCallback(async (tripId: string) => {
    setTripLoading(true);
    setTripError(null);
    try {
      const res = await api.getTripDetails(tripId);
      setTripDetails(res);
    } catch (err) {
      setTripError(err instanceof Error ? err.message : 'Failed to load trip details.');
    } finally {
      setTripLoading(false);
    }
  }, []);

  // Boot: verify existing cookie session + load invite preview if present
  useEffect(() => {
    let active = true;
    async function init() {
      if (pendingInviteCode) {
        try {
          const prev = await api.previewInvite(pendingInviteCode);
          if (active) setInvitePreview(prev.preview);
        } catch {
          // ignore invalid code preview
        }
      }

      try {
        const res = await api.me();
        if (active) {
          setUser(res.user);
        }
      } catch {
        // Not signed in yet
      } finally {
        if (active) setAuthChecked(true);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [pendingInviteCode]);

  // After user signs in, handle any pending ?join=CODE automatically and load dashboard
  useEffect(() => {
    if (!user) return;
    let active = true;
    async function syncAfterAuth() {
      if (pendingInviteCode) {
        try {
          const joined = await api.joinTrip(pendingInviteCode);
          if (active) {
            setPendingInviteCode(null);
            setInvitePreview(null);
            window.history.replaceState({}, '', window.location.pathname);
            setSelectedTripId(joined.tripId);
          }
        } catch {
          // If join fails, still show dashboard
          if (active) setPendingInviteCode(null);
        }
      }
      await loadDashboard();
    }
    void syncAfterAuth();
    return () => {
      active = false;
    };
  }, [user, pendingInviteCode, loadDashboard]);

  // Load selected trip details + periodic 12s background sync for multi-user collaboration
  useEffect(() => {
    if (!user || !selectedTripId) {
      setTripDetails(null);
      return;
    }
    void loadTrip(selectedTripId);
    const interval = window.setInterval(() => {
      void api
        .getTripDetails(selectedTripId)
        .then((res) => setTripDetails(res))
        .catch(() => {});
    }, 12000);
    return () => window.clearInterval(interval);
  }, [user, selectedTripId, loadTrip]);

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setDashboard(null);
    setSelectedTripId(null);
    setTripDetails(null);
  }

  async function handleLaunchDemo() {
    const res = await api.demoLogin('aman@tripsplit.demo');
    setUser(res.user);
    setSelectedTripId('trip-rajasthan-demo');
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading TripSplit...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthView
          onAuthenticated={(u, openDemoTripImmediately) => {
            setUser(u);
            if (openDemoTripImmediately) {
              setSelectedTripId('trip-rajasthan-demo');
            }
          }}
          invitePreview={invitePreview}
          pendingInviteCode={pendingInviteCode}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0F2547] text-white shrink-0">
          <div className="px-5 py-5 border-b border-white/10 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <Compass className="w-4 h-4 text-[#F97316]" />
            </div>
            <span className="text-lg font-bold tracking-tight">TripSplit</span>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
            <button
              type="button"
              onClick={() => {
                setSelectedTripId(null);
                void loadDashboard();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                selectedTripId === null
                  ? 'bg-white/15 text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-[#F97316]" />
              Dashboard
            </button>

            <div className="pt-4 pb-1 px-3 text-[11px] font-semibold text-slate-400">
              My Trips
            </div>
            {(dashboard?.trips ?? []).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTripId(t.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                  selectedTripId === t.id
                    ? 'bg-[#F97316] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="truncate">{t.name}</span>
                <span className="text-[10px] opacity-80 shrink-0">
                  {t.isDemo ? 'DEMO' : t.status}
                </span>
              </button>
            ))}
          </nav>

          <div className="p-3 border-t border-white/10 space-y-1">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                style={{ backgroundColor: user.avatarColor }}
              >
                {user.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="truncate flex-1 text-left">{user.name}</span>
              <UserIcon className="w-3.5 h-3.5 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Mobile Header (compact <= 56px) */}
        <header className="lg:hidden bg-[#0F2547] text-white px-4 h-14 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-base font-bold tracking-tight">TripSplit</span>
          </div>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Open user profile"
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white border border-white/20"
            style={{ backgroundColor: user.avatarColor }}
          >
            {user.name.slice(0, 2).toUpperCase()}
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 flex">
            <div className="w-72 bg-[#0F2547] text-white h-full flex flex-col p-4">
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <span className="text-base font-bold">TripSplit</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 py-4 space-y-1 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTripId(null);
                    setMobileMenuOpen(false);
                    void loadDashboard();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-white/10 text-left"
                >
                  <LayoutDashboard className="w-4 h-4 text-[#F97316]" />
                  Dashboard
                </button>
                {(dashboard?.trips ?? []).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedTripId(t.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-medium text-left truncate ${
                      selectedTripId === t.id ? 'bg-[#F97316] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleLogout();
                }}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
            <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="hidden lg:flex bg-white border-b border-slate-200 px-8 h-16 items-center justify-between gap-8">
            <div className="text-sm font-medium text-slate-500">
              <span>TripSplit</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-semibold text-[#0F2547]">
                {tripDetails ? tripDetails.trip.name : 'Dashboard'}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-[#0F2547] whitespace-nowrap shrink-0"
              >
                <span>{user.name}</span>
                {user.upiId && (
                  <span className="font-mono-num text-slate-400">· {user.upiId}</span>
                )}
              </button>
            </div>
          </header>

          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
            {selectedTripId ? (
              tripLoading && !tripDetails ? (
                <div className="space-y-4" aria-busy="true" aria-label="Loading trip workspace">
                  <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
                  <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
                </div>
              ) : tripError ? (
                <div className="bg-white border border-red-200 rounded-xl p-6 space-y-3">
                  <p className="text-sm font-semibold text-red-700">{tripError}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void loadTrip(selectedTripId)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#0F2547] text-white rounded-lg"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTripId(null)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg"
                    >
                      Back to Dashboard
                    </button>
                  </div>
                </div>
              ) : tripDetails ? (
                <TripWorkspace
                  details={tripDetails}
                  currentUser={user}
                  syncing={tripLoading}
                  onBack={() => {
                    setSelectedTripId(null);
                    void loadDashboard();
                  }}
                  onRefresh={() => loadTrip(selectedTripId)}
                  onUpdateDetails={(updater) =>
                    setTripDetails((prev) => (prev ? updater(prev) : prev))
                  }
                />
              ) : null
            ) : (
              <DashboardView
                data={dashboard}
                loading={dashboardLoading}
                error={dashboardError}
                isDemoUser={Boolean(user.isDemo)}
                onRefresh={loadDashboard}
                onSelectTrip={(id) => setSelectedTripId(id)}
                onJoinSuccess={async (tripId) => {
                  await loadDashboard();
                  setSelectedTripId(tripId);
                }}
                onLaunchDemo={handleLaunchDemo}
              />
            )}
          </main>
        </div>

        {profileOpen && (
          <ProfileModal
            user={user}
            onClose={() => setProfileOpen(false)}
            onUpdated={(updated) => setUser(updated)}
          />
        )}
      </div>
    </MotionConfig>
  );
}
