import React, { useEffect, useState } from 'react';
import { Archive, MapPin, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { CampusItem, HandoverLocation, Language, UserProfile } from '../types.ts';

interface AdminDashboardPageProps {
  user: UserProfile | null;
  lang: Language;
  onNavigate: (path: string) => void;
}

interface AdminMatchPair {
  id: number;
  confidenceScore: number;
  matchReasons: string[];
  status: string;
  lostItem: CampusItem;
  foundItem: CampusItem;
}

interface ActivityLogRow {
  id: number;
  action: string;
  entityType: string;
  entityId: number | null;
  createdAt: string;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ user, lang, onNavigate }) => {
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [matches, setMatches] = useState<AdminMatchPair[]>([]);
  const [locations, setLocations] = useState<HandoverLocation[]>([]);
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [feedback, setFeedback] = useState('');

  const [newLocName, setNewLocName] = useState('');
  const [newLocNameTa, setNewLocNameTa] = useState('');
  const [newLocBuilding, setNewLocBuilding] = useState('');
  const [newLocHours, setNewLocHours] = useState('Mon–Fri · 09:00 AM – 05:00 PM');

  const loadAll = async () => {
    if (!user || (user.role !== 'staff' && user.role !== 'admin')) return;
    try {
      const [overview, matchRes] = await Promise.all([
        apiFetch<{
          users: UserProfile[];
          locations: HandoverLocation[];
          activityLogs: ActivityLogRow[];
        }>('/api/admin/overview'),
        apiFetch<{ matches: AdminMatchPair[] }>('/api/matches'),
      ]);
      setUsersList(overview.users || []);
      setLocations(overview.locations || []);
      setLogs(overview.activityLogs || []);
      setMatches(matchRes.matches || []);
    } catch {
      // Handled via UI permissions guard
    }
  };

  useEffect(() => {
    loadAll();
  }, [user]);

  if (!user || (user.role !== 'staff' && user.role !== 'admin')) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
        <h1 className="text-2xl font-bold text-[#172033]">Staff or Administrator Access Required</h1>
        <p className="text-sm text-[#4F5D75]">
          This workspace is restricted to verified campus staff and administrators for claim verification, match auditing, and handover desk management.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/dashboard')}
          className="px-5 py-2.5 rounded-lg bg-[#6C5CE7] text-white text-sm font-semibold cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const handleMatchReview = async (id: number, status: 'reviewed_valid' | 'flagged_suspicious' | 'dismissed') => {
    try {
      await apiFetch(`/api/matches/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`Match #${id} marked ${status.replace('_', ' ')}.`);
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update match.');
    }
  };

  const handleRoleChange = async (targetUserId: number, role: 'student' | 'staff' | 'admin') => {
    try {
      await apiFetch(`/api/admin/users/${targetUserId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setFeedback(`Updated user #${targetUserId} role to ${role}.`);
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Role update requires admin privileges.');
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/handover-locations', {
        method: 'POST',
        body: JSON.stringify({
          name: newLocName,
          nameTa: newLocNameTa || newLocName,
          building: newLocBuilding,
          deskHours: newLocHours,
        }),
      });
      setNewLocName('');
      setNewLocNameTa('');
      setNewLocBuilding('');
      setFeedback('Added approved campus handover location.');
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to create handover desk.');
    }
  };

  const handleExpirySweep = async () => {
    try {
      const res = await apiFetch<{ archivedCount: number }>('/api/items/expire-sweep', {
        method: 'POST',
      });
      setFeedback(`Expiry sweep completed: ${res.archivedCount} expired item(s) archived.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Expiry sweep failed.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'adminTitle')}</h1>
          <p className="text-sm text-[#4F5D75] mt-1">
            Review smart matches, manage staff handover points, audit activity logs, and archive expired items.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/claims')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white cursor-pointer"
          >
            Review Ownership Claims
          </button>
          <button
            type="button"
            onClick={handleExpirySweep}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-[#D8DCF0] bg-white text-[#172033] hover:border-[#6C5CE7] cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Run Expiry Archive Sweep</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-white border border-[#6C5CE7] text-sm font-medium text-[#172033]">
          {feedback}
        </div>
      )}

      {/* Smart Matches Review */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#6C5CE7]" />
          <h2 className="text-lg font-bold text-[#172033]">Smart Match Moderation Queue ({matches.length})</h2>
        </div>

        {matches.length === 0 ? (
          <p className="text-sm text-[#4F5D75]">No active smart match pairs awaiting moderation.</p>
        ) : (
          <div className="divide-y divide-[#EEF0FA]">
            {matches.map((m) => (
              <div key={m.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#172033]">
                    <span className="font-mono-num text-[#6C5CE7] mr-2">{m.confidenceScore}%</span>
                    {m.lostItem.title} ↔ {m.foundItem.title}
                  </div>
                  <div className="text-xs text-[#4F5D75]">
                    Status: <span className="font-semibold text-[#172033]">{m.status}</span> · {m.matchReasons.join(' · ')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMatchReview(m.id, 'reviewed_valid')}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#00C9A7]/15 text-[#008C74] cursor-pointer"
                  >
                    Approve Match
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMatchReview(m.id, 'flagged_suspicious')}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 cursor-pointer"
                  >
                    Flag Suspicious
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMatchReview(m.id, 'dismissed')}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Safe Handover Locations Manager */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-[#00C9A7]" />
          <h2 className="text-lg font-bold text-[#172033]">Approved Campus Handover Locations</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {locations.map((loc) => (
            <div key={loc.id} className="p-4 rounded-lg border border-[#E5E7F2] bg-[#F7F7FF] space-y-1">
              <div className="text-sm font-semibold text-[#172033]">{loc.name}</div>
              <div className="text-xs text-[#4F5D75]">{loc.nameTa}</div>
              <div className="text-xs text-[#172033] pt-1">{loc.building}</div>
              <div className="font-mono-num text-[11px] text-[#6C5CE7]">{loc.deskHours}</div>
            </div>
          ))}
        </div>

        {user.role === 'admin' && (
          <form onSubmit={handleAddLocation} className="pt-4 border-t border-[#EEF0FA] grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={newLocName}
              onChange={(e) => setNewLocName(e.target.value)}
              placeholder="Desk Name (English)"
              className="text-xs border border-[#D8DCF0] rounded-lg px-3 py-2"
            />
            <input
              type="text"
              value={newLocNameTa}
              onChange={(e) => setNewLocNameTa(e.target.value)}
              placeholder="Desk Name (Tamil)"
              className="text-xs border border-[#D8DCF0] rounded-lg px-3 py-2"
            />
            <input
              type="text"
              required
              value={newLocBuilding}
              onChange={(e) => setNewLocBuilding(e.target.value)}
              placeholder="Building & Floor"
              className="text-xs border border-[#D8DCF0] rounded-lg px-3 py-2"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#172033] text-white cursor-pointer"
            >
              Add Handover Desk
            </button>
          </form>
        )}
      </section>

      {/* Users & RBAC */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#4F8CFF]" />
          <h2 className="text-lg font-bold text-[#172033]">Campus Accounts & Role Permissions</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7F2] text-[#4F5D75]">
              <tr>
                <th className="py-2.5 pr-4">Name</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Department</th>
                <th className="py-2.5 pr-4 text-right">Points</th>
                <th className="py-2.5 text-right">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0FA]">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-semibold text-[#172033]">{u.fullName}</td>
                  <td className="py-2.5 pr-4 text-[#4F5D75]">{u.email}</td>
                  <td className="py-2.5 pr-4 text-[#4F5D75]">{u.department}</td>
                  <td className="py-2.5 pr-4 text-right font-mono-num">{u.recoveryPoints}</td>
                  <td className="py-2.5 text-right">
                    {user.role === 'admin' ? (
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as 'student' | 'staff' | 'admin')}
                        className="border border-[#D8DCF0] rounded px-2 py-1 bg-white text-xs"
                      >
                        <option value="student">student</option>
                        <option value="staff">staff</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <span className="font-medium text-[#172033]">{u.role}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Activity Audit Logs */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-3">
        <h2 className="text-base font-bold text-[#172033]">Recent Activity Audit Log</h2>
        <div className="divide-y divide-[#EEF0FA] text-xs">
          {logs.slice(0, 12).map((l) => (
            <div key={l.id} className="py-2 flex items-center justify-between gap-4">
              <span className="font-mono-num text-[#172033]">
                {l.action} · {l.entityType} #{l.entityId ?? '—'}
              </span>
              <span className="font-mono-num text-[#4F5D75]">
                {new Date(l.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
