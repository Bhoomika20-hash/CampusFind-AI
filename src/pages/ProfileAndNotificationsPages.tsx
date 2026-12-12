import React, { useEffect, useState } from 'react';
import { Award, Bell, Check, History } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { Language, NotificationRecord, RecoveryHistoryEntry, UserProfile } from '../types.ts';

interface ProfilePageProps {
  user: UserProfile | null;
  lang: Language;
  onUserUpdate: (u: UserProfile) => void;
  onToggleLang: (lang: Language) => void;
  onNavigate: (path: string) => void;
}

interface PointEntry {
  id: number;
  points: number;
  reason: string;
  badgeAwarded: string | null;
  createdAt: string;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  lang,
  onUserUpdate,
  onToggleLang,
  onNavigate,
}) => {
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [studentId, setStudentId] = useState(user?.studentId ?? '');
  const [department, setDepartment] = useState(user?.department ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLang, setPreferredLang] = useState<Language>(user?.preferredLang ?? lang);
  const [pointHistory, setPointHistory] = useState<PointEntry[]>([]);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    apiFetch<{ pointHistory: PointEntry[] }>('/api/auth/me')
      .then((res) => setPointHistory(res.pointHistory || []))
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#172033]">Sign in to view your profile</h1>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="px-5 py-2.5 rounded-lg bg-[#6C5CE7] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    const res = await apiFetch<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, studentId, department, phone, preferredLang }),
    });
    onUserUpdate(res.user);
    onToggleLang(res.user.preferredLang);
    setSavedMsg('Profile preferences updated in PostgreSQL.');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'profileTitle')}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-7 bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#172033]">Account Details</h2>
          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Student / Staff ID</label>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Private Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Interface Language</label>
              <select
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value as Language)}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2 bg-white"
              >
                <option value="en">English</option>
                <option value="ta">தமிழ் (Tamil)</option>
              </select>
            </div>
          </div>
          {savedMsg && <p className="text-xs font-medium text-[#008C74]">{savedMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white cursor-pointer"
          >
            Save Profile
          </button>
        </form>

        <div className="lg:col-span-5 bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#00C9A7]" />
              <h2 className="text-base font-bold text-[#172033]">Recovery Points & Badges</h2>
            </div>
            <span className="font-mono-num text-xl font-bold text-[#6C5CE7]">{user.recoveryPoints} pts</span>
          </div>

          <div className="text-xs text-[#4F5D75] border-b border-[#EEF0FA] pb-3">
            Badges:{' '}
            <span className="font-semibold text-[#172033]">
              {user.badges.map((b) => b.replace(/_/g, ' ')).join(' · ')}
            </span>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {pointHistory.length === 0 ? (
              <p className="text-xs text-[#4F5D75]">No point transactions recorded yet.</p>
            ) : (
              pointHistory.map((p) => (
                <div key={p.id} className="text-xs flex items-start justify-between gap-3 py-1.5 border-b border-[#F7F7FF]">
                  <div>
                    <div className="text-[#172033]">{p.reason}</div>
                    {p.badgeAwarded && (
                      <div className="text-[#008C74] font-semibold">Badge unlocked: {p.badgeAwarded.replace(/_/g, ' ')}</div>
                    )}
                  </div>
                  <span className="font-mono-num font-bold text-[#6C5CE7] shrink-0">+{p.points}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface NotificationsPageProps {
  user: UserProfile | null;
  lang: Language;
  onRefreshCount: () => void;
  onNavigate: (path: string) => void;
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  user,
  lang,
  onRefreshCount,
  onNavigate,
}) => {
  const [items, setItems] = useState<NotificationRecord[]>([]);

  const load = async () => {
    if (!user) return;
    const res = await apiFetch<{ notifications: NotificationRecord[] }>('/api/notifications');
    setItems(res.notifications || []);
  };

  useEffect(() => {
    load();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#172033]">Sign in to view notifications</h1>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="px-5 py-2.5 rounded-lg bg-[#6C5CE7] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await load();
    onRefreshCount();
  };

  const markOneRead = async (id: number, relatedItemId: number | null) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    onRefreshCount();
    if (relatedItemId) onNavigate(`/items/${relatedItemId}`);
    else await load();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-[#6C5CE7]" />
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'notificationsTitle')}</h1>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DCF0] bg-white text-[#172033] cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Mark All Read</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-10 text-center text-sm text-[#4F5D75]">
          You are all caught up. No notifications yet.
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7F2] rounded-xl divide-y divide-[#EEF0FA]">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => markOneRead(n.id, n.relatedItemId)}
              className={`w-full text-left p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F7F7FF] transition-colors cursor-pointer ${
                !n.isRead ? 'bg-[#6C5CE7]/4' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#172033]">
                  {lang === 'ta' ? n.titleTa : n.title}
                  {!n.isRead && <span className="ml-2 text-xs font-semibold text-[#6C5CE7]">New</span>}
                </div>
                <div className="text-xs text-[#4F5D75]">{lang === 'ta' ? n.messageTa : n.message}</div>
              </div>
              <span className="font-mono-num text-xs text-[#4F5D75] shrink-0">
                {new Date(n.createdAt).toLocaleString()}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface RecoveryHistoryPageProps {
  lang: Language;
  onNavigate: (path: string) => void;
}

export const RecoveryHistoryPage: React.FC<RecoveryHistoryPageProps> = ({ lang, onNavigate }) => {
  const [rows, setRows] = useState<RecoveryHistoryEntry[]>([]);

  useEffect(() => {
    fetch('/api/recovery-history')
      .then((r) => r.json())
      .then((d) => setRows(d.history || []))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center gap-2.5">
        <History className="w-5 h-5 text-[#00C9A7]" />
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'historyTitle')}</h1>
          <p className="text-sm text-[#4F5D75]">Chronological audit trail of campus item registrations, verifications, and completed handovers.</p>
        </div>
      </div>

      <div className="bg-white border border-[#E5E7F2] rounded-xl overflow-hidden">
        <div className="divide-y divide-[#EEF0FA]">
          {rows.map((r) => (
            <div key={r.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs text-[#4F5D75]">
                  <span className="font-semibold text-[#6C5CE7]">{r.status}</span>
                  <span className="mx-1.5">·</span>
                  <span>{r.category}</span>
                  <span className="mx-1.5">·</span>
                  <span>{r.location}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/items/${r.itemId}`)}
                  className="text-sm font-semibold text-[#172033] hover:text-[#6C5CE7] cursor-pointer text-left"
                >
                  {r.itemTitle}
                </button>
                <div className="text-xs text-[#4F5D75]">{r.note}</div>
              </div>
              <span className="font-mono-num text-xs text-[#4F5D75] shrink-0">
                {new Date(r.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
