import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, ShieldCheck, XCircle } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { ClaimRecord, HandoverLocation, Language, UserProfile } from '../types.ts';

interface ClaimsPageProps {
  user: UserProfile | null;
  lang: Language;
  onNavigate: (path: string) => void;
}

export const ClaimsPage: React.FC<ClaimsPageProps> = ({ user, lang, onNavigate }) => {
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [locations, setLocations] = useState<HandoverLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [handoverCodeInputs, setHandoverCodeInputs] = useState<Record<number, string>>({});
  const [staffNotesInputs, setStaffNotesInputs] = useState<Record<number, string>>({});
  const [deskInputs, setDeskInputs] = useState<Record<number, number>>({});
  const [feedback, setFeedback] = useState('');

  const loadClaims = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [claimsRes, locRes] = await Promise.all([
        apiFetch<{ claims: ClaimRecord[] }>('/api/claims'),
        apiFetch<{ locations: HandoverLocation[] }>('/api/handover-locations'),
      ]);
      setClaims(claimsRes.claims || []);
      setLocations(locRes.locations || []);
    } catch {
      setClaims([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#172033]">Sign in to manage claims & handovers</h1>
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

  const isStaff = user.role === 'staff' || user.role === 'admin';

  const handleVerify = async (claimId: number, decision: 'approve' | 'reject' | 'dispute') => {
    setFeedback('');
    try {
      const res = await apiFetch<{ handoverCode?: string }>(`/api/claims/${claimId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          staffNotes: staffNotesInputs[claimId] || '',
          handoverLocationId: deskInputs[claimId] || undefined,
        }),
      });
      setFeedback(
        res.handoverCode
          ? `Claim #${claimId} verified! Handover Code issued: ${res.handoverCode}`
          : `Claim #${claimId} updated (${decision}).`,
      );
      await loadClaims();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleConfirmHandover = async (claimId: number, side: 'owner' | 'staff_or_finder') => {
    setFeedback('');
    const code = handoverCodeInputs[claimId] || '';
    try {
      const res = await apiFetch<{ completed: boolean }>(`/api/claims/${claimId}/handover/confirm`, {
        method: 'POST',
        body: JSON.stringify({ handoverCode: code, side }),
      });
      setFeedback(
        res.completed
          ? `Two-sided handover completed for Claim #${claimId}! Item marked Recovered.`
          : `Confirmation recorded for Claim #${claimId}. Waiting on the second party to complete handover.`,
      );
      await loadClaims();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Handover confirmation failed.');
    }
  };

  const handleDispute = async (claimId: number) => {
    const reason = staffNotesInputs[claimId] || 'Ownership details contested';
    try {
      await apiFetch(`/api/claims/${claimId}/dispute`, {
        method: 'POST',
        body: JSON.stringify({ disputeReason: reason }),
      });
      setFeedback(`Dispute recorded on Claim #${claimId} for staff escalation.`);
      await loadClaims();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not log dispute.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'claimsTitle')}</h1>
        <p className="text-sm text-[#4F5D75] mt-1">
          Two-sided secure recovery workflow: Staff verification issues a 48-hour code validated by both owner and staff/finder.
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-white border border-[#6C5CE7] text-sm font-medium text-[#172033]">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 text-sm text-[#4F5D75]">
          Loading claims...
        </div>
      ) : claims.length === 0 ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-10 text-center space-y-3">
          <div className="text-sm font-medium text-[#172033]">No active claims associated with your account.</div>
          <button
            type="button"
            onClick={() => onNavigate('/browse')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white cursor-pointer"
          >
            Browse Found Items
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {claims.map((c) => (
            <div key={c.id} className="bg-white border border-[#E5E7F2] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#4F5D75]">
                    Claim <span className="font-mono-num">#{c.id}</span> · Claimant: {c.claimant.fullName} ({c.claimant.department})
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/items/${c.item.id}`)}
                    className="text-lg font-bold text-[#172033] hover:text-[#6C5CE7] cursor-pointer text-left mt-0.5"
                  >
                    {c.item.title}
                  </button>
                </div>

                <span
                  className={`text-xs font-semibold px-3 py-1 rounded-md border ${
                    c.status === 'Recovered'
                      ? 'bg-[#00C9A7]/10 border-[#00C9A7]/40 text-[#008C74]'
                      : c.status === 'Rejected'
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-[#6C5CE7]/10 border-[#6C5CE7]/30 text-[#6C5CE7]'
                  }`}
                >
                  {c.status}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-[#F7F7FF] p-4 rounded-lg border border-[#EEF0FA]">
                <div>
                  <div className="font-semibold text-[#4F5D75]">Submitted Ownership Proof</div>
                  <div className="text-[#172033] mt-1">{c.ownershipProof}</div>
                </div>
                <div>
                  <div className="font-semibold text-[#4F5D75]">Assigned Handover Desk & Notes</div>
                  <div className="text-[#172033] mt-1">
                    {c.handoverLocation ? `${c.handoverLocation.name} (${c.handoverLocation.building})` : 'Pending desk assignment'}
                  </div>
                  {c.staffNotes && <div className="text-[#4F5D75] mt-1">Staff note: {c.staffNotes}</div>}
                </div>
              </div>

              {/* Staff Verification Actions */}
              {isStaff && (c.status === 'Verification Pending' || c.status === 'Disputed') && (
                <div className="border-t border-[#EEF0FA] pt-4 space-y-3">
                  <div className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#6C5CE7]" />
                    <span>Staff Verification Review</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={deskInputs[c.id] ?? c.handoverLocation?.id ?? locations[0]?.id ?? ''}
                      onChange={(e) => setDeskInputs({ ...deskInputs, [c.id]: Number(e.target.value) })}
                      className="text-xs border border-[#D8DCF0] rounded-lg px-3 py-2 bg-white"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={staffNotesInputs[c.id] || ''}
                      onChange={(e) => setStaffNotesInputs({ ...staffNotesInputs, [c.id]: e.target.value })}
                      placeholder="Verification notes or rejection reason..."
                      className="text-xs border border-[#D8DCF0] rounded-lg px-3 py-2"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerify(c.id, 'approve')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#00C9A7] text-[#172033] hover:bg-[#00B596] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verify & Generate Handover Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerify(c.id, 'reject')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject Claim</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Two-Sided Handover Verification */}
              {c.status === 'Handover Pending' && (
                <div className="border-t border-[#EEF0FA] pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#172033]">
                      <KeyRound className="w-4 h-4 text-[#6C5CE7]" />
                      <span>Two-Sided Handover Confirmation</span>
                    </div>
                    {c.handoverCodePreview && (
                      <div className="text-xs">
                        Active Code:{' '}
                        <span className="font-mono-num font-bold text-[#6C5CE7] bg-[#F7F7FF] px-2 py-0.5 rounded border border-[#D8DCF0]">
                          {c.handoverCodePreview}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-[#E5E7F2] flex items-center justify-between">
                      <span>Owner Confirmation</span>
                      <span className={c.handoverConfirmation?.ownerConfirmed ? 'font-semibold text-[#008C74]' : 'text-[#4F5D75]'}>
                        {c.handoverConfirmation?.ownerConfirmed ? 'Confirmed' : 'Pending'}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#E5E7F2] flex items-center justify-between">
                      <span>Staff / Finder Confirmation</span>
                      <span className={c.handoverConfirmation?.staffOrFinderConfirmed ? 'font-semibold text-[#008C74]' : 'text-[#4F5D75]'}>
                        {c.handoverConfirmation?.staffOrFinderConfirmed ? 'Confirmed' : 'Pending'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={handoverCodeInputs[c.id] || ''}
                      onChange={(e) =>
                        setHandoverCodeInputs({ ...handoverCodeInputs, [c.id]: e.target.value.toUpperCase() })
                      }
                      placeholder="Enter 6-char Handover Code"
                      className="font-mono-num text-xs border border-[#D8DCF0] rounded-lg px-3 py-2 uppercase w-52"
                    />
                    {c.claimantId === user.id && !c.handoverConfirmation?.ownerConfirmed && (
                      <button
                        type="button"
                        onClick={() => handleConfirmHandover(c.id, 'owner')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white cursor-pointer"
                      >
                        Confirm as Owner
                      </button>
                    )}
                    {(isStaff || c.item.reporterId === user.id) &&
                      !c.handoverConfirmation?.staffOrFinderConfirmed && (
                        <button
                          type="button"
                          onClick={() => handleConfirmHandover(c.id, 'staff_or_finder')}
                          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#172033] text-white cursor-pointer"
                        >
                          Confirm as Staff / Finder
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => handleDispute(c.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-amber-700 border border-amber-200 hover:bg-amber-50 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Flag Dispute</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
