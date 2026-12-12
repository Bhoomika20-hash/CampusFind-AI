import React, { useEffect, useState } from 'react';
import { Award, Bell, CheckCircle2, PlusCircle, Sparkles } from 'lucide-react';
import { ItemImageCard } from '../components/ItemImageCard.tsx';
import { apiFetch } from '../lib/api.ts';
import type { CampusItem, ClaimRecord, Language, UserProfile } from '../types.ts';

interface DashboardPageProps {
  user: UserProfile;
  lang: Language;
  onNavigate: (path: string) => void;
}

interface MatchPair {
  id: number;
  confidenceScore: number;
  matchReasons: string[];
  status: string;
  lostItem: CampusItem;
  foundItem: CampusItem;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, lang, onNavigate }) => {
  const [myItems, setMyItems] = useState<CampusItem[]>([]);
  const [matches, setMatches] = useState<MatchPair[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{ items: CampusItem[] }>('/api/items?mine=true'),
      apiFetch<{ matches: MatchPair[] }>('/api/matches'),
      apiFetch<{ claims: ClaimRecord[] }>('/api/claims'),
    ])
      .then(([itemsRes, matchesRes, claimsRes]) => {
        setMyItems(itemsRes.items || []);
        setMatches(matchesRes.matches || []);
        setClaims(claimsRes.claims || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#4F5D75]">
            {user.department} · {user.role.toUpperCase()} {user.studentId ? `· ${user.studentId}` : ''}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033] mt-0.5">
            {lang === 'ta' ? `வணக்கம், ${user.fullName}` : `Welcome back, ${user.fullName}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/report/lost')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white hover:bg-[#5B4BD6] cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Report Lost</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/report/found')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#00C9A7] text-[#172033] hover:bg-[#00B596] cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Register Found (+25 pts)</span>
          </button>
        </div>
      </div>

      {/* 4-Metric Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-5">
          <div className="text-xs text-[#4F5D75]">My Active Reports</div>
          <div className="font-mono-num text-2xl font-bold text-[#172033] mt-1">{myItems.length}</div>
        </div>
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-5">
          <div className="text-xs text-[#4F5D75]">Smart Matches</div>
          <div className="font-mono-num text-2xl font-bold text-[#4F8CFF] mt-1">{matches.length}</div>
        </div>
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-5">
          <div className="text-xs text-[#4F5D75]">Claims Involved</div>
          <div className="font-mono-num text-2xl font-bold text-[#6C5CE7] mt-1">{claims.length}</div>
        </div>
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-5">
          <div className="text-xs text-[#4F5D75] flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[#00C9A7]" />
            <span>Recovery Points</span>
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#008C74] mt-1">
            {user.recoveryPoints}
          </div>
        </div>
      </div>

      {/* Earned Badges & Quick Tools */}
      <div className="bg-white border border-[#E5E7F2] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#172033]">Earned Campus Badges</div>
          <div className="text-xs text-[#4F5D75]">
            {user.badges.length > 0
              ? user.badges.map((b) => b.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())).join(' · ')
              : 'Submit a found item report to earn your Honest Finder badge.'}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/assistant')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C5CE7] hover:underline cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Recovery Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/notifications')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F5D75] hover:text-[#172033] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>View Alerts</span>
          </button>
        </div>
      </div>

      {/* Smart Matches Table */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#172033]">Active Smart Item Matches</h2>
        {loading ? (
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 text-sm text-[#4F5D75]">
            Loading matches...
          </div>
        ) : matches.length === 0 ? (
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 text-sm text-[#4F5D75]">
            No active smart matches for your items yet. Check Browse Items or ask the Recovery Assistant.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {matches.map((m) => (
              <div key={m.id} className="bg-white border border-[#E5E7F2] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-sm font-bold text-[#6C5CE7]">
                    {m.confidenceScore}% Match Confidence
                  </span>
                  <span className="text-xs font-medium text-[#4F5D75]">{m.status.replace('_', ' ')}</span>
                </div>
                <div className="text-sm text-[#172033]">
                  <span className="font-semibold">Lost:</span> {m.lostItem.title}
                  <span className="mx-2 text-[#9AA4B8]">↔</span>
                  <span className="font-semibold">Found:</span> {m.foundItem.title}
                </div>
                <div className="text-xs text-[#4F5D75]">
                  {m.matchReasons.join(' · ')}
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/items/${m.foundItem.id}`)}
                    className="text-xs font-semibold text-[#6C5CE7] hover:underline cursor-pointer"
                  >
                    Inspect Found Item & Claim
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/items/${m.lostItem.id}`)}
                    className="text-xs font-medium text-[#4F5D75] hover:text-[#172033] cursor-pointer"
                  >
                    View Lost Report
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Reports */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#172033]">My Reported Items</h2>
          <button
            type="button"
            onClick={() => onNavigate('/claims')}
            className="text-xs font-semibold text-[#6C5CE7] hover:underline cursor-pointer"
          >
            Manage Claims ({claims.length})
          </button>
        </div>

        {myItems.length === 0 ? (
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-8 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-[#6C5CE7]/60 mx-auto" />
            <div className="text-sm font-medium text-[#172033]">You have not submitted any item reports yet.</div>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/report/lost')}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white cursor-pointer"
              >
                Report Lost Item
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/report/found')}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#D8DCF0] text-[#172033] cursor-pointer"
              >
                Register Found Item
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {myItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(`/items/${item.id}`)}
                className="group text-left bg-white border border-[#E5E7F2] rounded-xl overflow-hidden hover:border-[#6C5CE7] transition-colors cursor-pointer"
              >
                <ItemImageCard src={item.publicImageUrl} alt={item.title} />
                <div className="p-4 space-y-1.5">
                  <div className="text-xs text-[#4F5D75]">
                    {item.reportType.toUpperCase()} · {item.category} · {item.eventDate}
                  </div>
                  <div className="text-sm font-semibold text-[#172033] line-clamp-1">{item.title}</div>
                  <div className="text-xs font-medium text-[#6C5CE7]">{item.status}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
