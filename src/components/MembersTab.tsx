import { useState } from 'react';
import { Check, Copy, Shield, UserCheck, UserMinus, X } from 'lucide-react';
import { api } from '../api/client';
import type { Trip, TripMember, User } from '../types';

interface MembersTabProps {
  trip: Trip;
  members: TripMember[];
  currentUser: User;
  onMembersUpdated: (members: TripMember[]) => void;
}

export function MembersTab({
  trip,
  members,
  currentUser,
  onMembersUpdated,
}: MembersTabProps) {
  const isAdmin = trip.myRole === 'admin';
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Leave/join date adjustment modal
  const [editingMember, setEditingMember] = useState<TripMember | null>(null);
  const [leaveModalMember, setLeaveModalMember] = useState<TripMember | null>(null);
  const [dateValue, setDateValue] = useState('');

  const shareUrl = `${window.location.origin}/?join=${encodeURIComponent(trip.inviteCode)}`;

  async function copyText(text: string, which: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      setError('Clipboard unavailable. Copy the invite code manually.');
    }
  }

  async function handleConfirmLeave() {
    if (!leaveModalMember) return;
    setBusyId(leaveModalMember.id);
    setError(null);
    try {
      const iso = dateValue ? `${dateValue}T23:59:00.000Z` : undefined;
      const res = await api.markMemberLeft(trip.id, leaveModalMember.id, iso);
      onMembersUpdated(res.members);
      setLeaveModalMember(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark member as left.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReactivate(member: TripMember) {
    setBusyId(member.id);
    setError(null);
    try {
      const res = await api.reactivateMember(trip.id, member.id);
      onMembersUpdated(res.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reactivate member.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveMemberDatesAndRole() {
    if (!editingMember) return;
    setBusyId(editingMember.id);
    setError(null);
    try {
      const joinedAtIso = dateValue ? `${dateValue}T09:00:00.000Z` : editingMember.joinedAt;
      const res = await api.updateMember(trip.id, editingMember.id, {
        joinedAt: joinedAtIso,
      });
      onMembersUpdated(res.members);
      setEditingMember(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update join date.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleRole(member: TripMember) {
    setBusyId(member.id);
    setError(null);
    try {
      const nextRole = member.role === 'admin' ? 'member' : 'admin';
      const res = await api.updateMember(trip.id, member.id, { role: nextRole });
      onMembersUpdated(res.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Invite Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#0F2547]">Invite Collaborators</h2>
          <p className="text-xs text-slate-600">
            Anyone joining via this code or link has their join timestamp recorded automatically and skips earlier bills by default.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-xs text-slate-500">Code:</span>
            <span className="text-sm font-bold font-mono-num text-[#0F2547]">
              {trip.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => void copyText(trip.inviteCode, 'code')}
              aria-label="Copy invite code"
              className="p-1 text-slate-500 hover:text-[#0F2547]"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void copyText(shareUrl, 'link')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Join Link Copied' : 'Copy Shareable Join Link'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Members Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0F2547]">
            Trip Members ({members.length})
          </h3>
          <span className="text-xs text-slate-500">
            Your role: <strong className="text-[#0F2547] capitalize">{trip.myRole}</strong>
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {members.map((m) => {
            const isSelf = m.userId === currentUser.id;
            return (
              <div
                key={m.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0F2547]">{m.name}</span>
                      {isSelf && <span className="text-xs text-slate-500">(You)</span>}
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          m.role === 'admin' ? 'text-[#EA580C]' : 'text-slate-600'
                        }`}
                      >
                        {m.role === 'admin' ? 'Trip Admin' : 'Member'}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-semibold ${
                          m.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {m.status === 'active' ? 'Active' : 'Left Trip'}
                      </span>
                      {m.joinedAt.slice(0, 10) > trip.startDate && (
                        <>
                          <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                          <span className="text-xs font-semibold text-[#2563EB]">
                            Late Joiner
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{m.email}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        Joined: {m.joinedAt.slice(0, 10)}
                      </span>
                      {m.leftAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-[#EA580C]">
                            Left: {m.leftAt.slice(0, 10)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => {
                        setEditingMember(m);
                        setDateValue(m.joinedAt.slice(0, 10));
                      }}
                      aria-label={`Edit join date for ${m.name}`}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                    >
                      Edit Join Date
                    </button>

                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => void handleToggleRole(m)}
                      aria-label={`${m.role === 'admin' ? 'Make Member' : 'Make Admin'} ${m.name}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      {m.role === 'admin' ? 'Make Member' : 'Make Admin'}
                    </button>

                    {m.status === 'active' ? (
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => {
                          setLeaveModalMember(m);
                          setDateValue(new Date().toISOString().slice(0, 10));
                        }}
                        aria-label={`Mark ${m.name} as left`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-red-200 rounded-lg text-red-700 hover:bg-red-50"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        Mark Left
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => void handleReactivate(m)}
                        aria-label={`Reactivate ${m.name}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-emerald-200 rounded-lg text-emerald-700 hover:bg-emerald-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Reactivate
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mark Member Left Modal */}
      {leaveModalMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="leave-modal-title" className="text-base font-bold text-[#0F2547]">
                Mark {leaveModalMember.name} as Left
              </h3>
              <button
                type="button"
                onClick={() => setLeaveModalMember(null)}
                aria-label="Close mark left dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Expenses dated after this leave date will automatically exclude {leaveModalMember.name}.
            </p>
            <div>
              <label htmlFor="leave-date-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Leave Date
              </label>
              <input
                id="leave-date-input"
                type="date"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLeaveModalMember(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmLeave()}
                disabled={busyId === leaveModalMember.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Confirm Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Join Date Modal */}
      {editingMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-date-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="join-date-modal-title" className="text-base font-bold text-[#0F2547]">
                Edit Join Date for {editingMember.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close join date dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label htmlFor="edit-join-date-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Joined Date
              </label>
              <input
                id="edit-join-date-input"
                type="date"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveMemberDatesAndRole()}
                disabled={busyId === editingMember.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2547] hover:bg-[#173463] rounded-lg"
              >
                Save Date
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
