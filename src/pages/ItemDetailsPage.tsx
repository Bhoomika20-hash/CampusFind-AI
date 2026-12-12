import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  Fingerprint,
  MapPin,
  QrCode,
  Shield,
  Sparkles,
} from 'lucide-react';
import { ItemImageCard } from '../components/ItemImageCard.tsx';
import { StatusTimeline } from '../components/StatusTimeline.tsx';
import { apiFetch } from '../lib/api.ts';
import type {
  CampusItem,
  HandoverLocation,
  Language,
  RecoveryHistoryEntry,
  SmartMatchItem,
  UserProfile,
} from '../types.ts';

interface ItemDetailsPageProps {
  itemId: number;
  lang: Language;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}

interface ItemDetailResponse {
  item: CampusItem;
  reporter: { fullName: string; department: string; role: string };
  qrDataUrl: string;
  qrPayload: string;
  history: RecoveryHistoryEntry[];
  matches: SmartMatchItem[];
  handoverLocations: HandoverLocation[];
}

export const ItemDetailsPage: React.FC<ItemDetailsPageProps> = ({
  itemId,
  lang,
  user,
  onNavigate,
}) => {
  const [data, setData] = useState<ItemDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showOriginal, setShowOriginal] = useState(false);

  const [ownershipProof, setOwnershipProof] = useState('');
  const [identifyingDetails, setIdentifyingDetails] = useState('');
  const [selectedDeskId, setSelectedDeskId] = useState<string>('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimMessage, setClaimMessage] = useState('');

  const loadDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ItemDetailResponse>(`/api/items/${itemId}`);
      setData(res);
      if (res.handoverLocations[0]) {
        setSelectedDeskId(String(res.handoverLocations[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load item details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [itemId]);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNavigate('/login');
      return;
    }
    setClaimSubmitting(true);
    setClaimMessage('');
    try {
      await apiFetch('/api/claims', {
        method: 'POST',
        body: JSON.stringify({
          itemId,
          ownershipProof,
          identifyingDetails,
          handoverLocationId: selectedDeskId ? Number(selectedDeskId) : null,
        }),
      });
      setClaimMessage('Ownership claim submitted! Campus staff will review your proof.');
      setOwnershipProof('');
      setIdentifyingDetails('');
      await loadDetails();
    } catch (err) {
      setClaimMessage(err instanceof Error ? err.message : 'Failed to submit claim.');
    } finally {
      setClaimSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 text-sm text-[#4F5D75]">
        Loading item digital passport...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="text-lg font-bold text-[#172033]">{error || 'Item not found'}</div>
        <button
          type="button"
          onClick={() => onNavigate('/browse')}
          className="px-4 py-2 rounded-lg bg-[#6C5CE7] text-white text-xs font-semibold cursor-pointer"
        >
          Return to Browse
        </button>
      </div>
    );
  }

  const { item, reporter, qrDataUrl, history, matches, handoverLocations } = data;
  const activeImage =
    showOriginal && item.canViewSensitive && item.originalImageUrl
      ? item.originalImageUrl
      : item.publicImageUrl;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('/browse')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F5D75] hover:text-[#172033] cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Campus Items</span>
      </button>

      {/* Main Split: Photo + Digital Passport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E5E7F2] rounded-xl overflow-hidden">
            <ItemImageCard src={activeImage} alt={item.title} aspectClass="aspect-[16/10]" />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#4F5D75] flex flex-wrap items-center gap-2">
                  <span className={item.reportType === 'found' ? 'font-bold text-[#008C74]' : 'font-bold text-[#6C5CE7]'}>
                    {item.reportType.toUpperCase()}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.color}</span>
                  {item.brand && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.brand}</span>
                    </>
                  )}
                </div>

                {item.hasPrivacyMask && (
                  <div className="flex items-center gap-2 text-xs text-[#008C74] font-medium">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Privacy Shield Active</span>
                    {item.canViewSensitive && item.originalImageUrl && (
                      <button
                        type="button"
                        onClick={() => setShowOriginal((v) => !v)}
                        className="inline-flex items-center gap-1 ml-2 text-[#6C5CE7] hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{showOriginal ? 'Show Masked' : 'Staff/Owner Original'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{item.title}</h1>
              <p className="text-sm text-[#4F5D75] leading-relaxed">{item.description}</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-[#EEF0FA] text-xs">
                <div>
                  <div className="text-[#4F5D75]">Location</div>
                  <div className="font-semibold text-[#172033] mt-0.5">{item.location}</div>
                </div>
                <div>
                  <div className="text-[#4F5D75]">Date</div>
                  <div className="font-mono-num font-semibold text-[#172033] mt-0.5">{item.eventDate}</div>
                </div>
                <div>
                  <div className="text-[#4F5D75]">Current Status</div>
                  <div className="font-semibold text-[#6C5CE7] mt-0.5">{item.status}</div>
                </div>
                <div>
                  <div className="text-[#4F5D75]">Reported By</div>
                  <div className="font-semibold text-[#172033] mt-0.5">{reporter.fullName}</div>
                </div>
                <div>
                  <div className="text-[#4F5D75]">Department</div>
                  <div className="font-semibold text-[#172033] mt-0.5">{reporter.department}</div>
                </div>
                <div>
                  <div className="text-[#4F5D75]">Input Method</div>
                  <div className="font-semibold text-[#172033] mt-0.5">
                    {item.reportedViaVoice ? 'Voice Assisted' : 'Standard Form'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Digital Passport + QR + Claim Box */}
        <div className="lg:col-span-5 space-y-6">
          {/* Feature 3: Smart Item Fingerprint + QR Passport */}
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-5 h-5 text-[#6C5CE7]" />
                <h2 className="text-base font-bold text-[#172033]">Digital Item Passport</h2>
              </div>
              <QrCode className="w-4 h-4 text-[#4F5D75]" />
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Passport for ${item.fingerprint?.fingerprintCode ?? item.id}`}
                  className="w-32 h-32 rounded-lg border border-[#E5E7F2] p-1 bg-white shrink-0"
                />
              )}
              <div className="space-y-2 text-xs flex-1 min-w-0">
                <div>
                  <div className="text-[#4F5D75]">Fingerprint ID</div>
                  <div className="font-mono-num text-sm font-bold text-[#172033] mt-0.5">
                    {item.fingerprint?.fingerprintCode ?? `CF-FP-${item.id}`}
                  </div>
                </div>
                {item.fingerprint?.stickers && (
                  <div>
                    <span className="text-[#4F5D75]">Stickers: </span>
                    <span className="font-medium text-[#172033]">{item.fingerprint.stickers}</span>
                  </div>
                )}
                {item.fingerprint?.patterns && (
                  <div>
                    <span className="text-[#4F5D75]">Pattern: </span>
                    <span className="font-medium text-[#172033]">{item.fingerprint.patterns}</span>
                  </div>
                )}
                <div>
                  <span className="text-[#4F5D75]">Private Marks: </span>
                  <span className="font-medium text-[#172033]">
                    {item.canViewSensitive
                      ? item.fingerprint?.uniqueMarks || item.identifyingFeatures || 'None recorded'
                      : 'Protected (staff & reporter only)'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Claim Submission Form */}
          {item.status !== 'Recovered' && item.status !== 'Archived' && (
            <div className="bg-white border border-[#E5E7F2] rounded-xl p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-[#172033]">Submit Ownership Claim</h2>
              <p className="text-xs text-[#4F5D75]">
                Enter confidential details that only the rightful owner knows (serial suffix, hidden scratches, contents).
              </p>

              <form onSubmit={handleClaimSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1">
                    Confidential Ownership Proof *
                  </label>
                  <textarea
                    required
                    minLength={8}
                    rows={3}
                    value={ownershipProof}
                    onChange={(e) => setOwnershipProof(e.target.value)}
                    placeholder="Describe unique marks, serial suffix, or contents inside..."
                    className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 focus:outline-none focus:border-[#6C5CE7]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172033] mb-1">
                    Preferred Safe Campus Handover Desk
                  </label>
                  <select
                    value={selectedDeskId}
                    onChange={(e) => setSelectedDeskId(e.target.value)}
                    className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 bg-white"
                  >
                    {handoverLocations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {lang === 'ta' ? loc.nameTa : loc.name} ({loc.building})
                      </option>
                    ))}
                  </select>
                </div>

                {claimMessage && (
                  <div className="p-2.5 rounded-lg bg-[#F7F7FF] border border-[#D8DCF0] text-xs font-medium text-[#172033] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00C9A7] shrink-0" />
                    <span>{claimMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={claimSubmitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#6C5CE7] hover:bg-[#5B4BD6] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {user
                    ? claimSubmitting
                      ? 'Submitting Claim...'
                      : 'Submit Ownership Claim'
                    : 'Sign In to Claim Item'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Feature 1: Potential Smart Matches */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#6C5CE7]" />
          <h2 className="text-lg font-bold text-[#172033]">
            Smart Item Matching Results ({matches.length})
          </h2>
        </div>

        {matches.length === 0 ? (
          <p className="text-sm text-[#4F5D75]">
            No active opposite-type matches exceed the confidence threshold yet. New campus reports are automatically scored in real time.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {matches.map((m) => (
              <div
                key={m.matchId}
                className="p-4 rounded-xl border border-[#E5E7F2] bg-[#F7F7FF] flex flex-col justify-between space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono-num text-sm font-bold text-[#6C5CE7]">
                      {m.confidenceScore}% Match Confidence
                    </div>
                    <h3 className="text-sm font-semibold text-[#172033] mt-0.5">
                      {m.otherItem.title}
                    </h3>
                    <div className="text-xs text-[#4F5D75]">
                      {m.otherItem.reportType.toUpperCase()} · {m.otherItem.location} · {m.otherItem.eventDate}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/items/${m.otherItem.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#D8DCF0] text-xs font-semibold text-[#172033] hover:border-[#6C5CE7] shrink-0 cursor-pointer"
                  >
                    Open
                  </button>
                </div>
                <div className="text-xs text-[#4F5D75] border-t border-[#E5E7F2] pt-2">
                  Why matched: {m.matchReasons.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Feature 8: Recovery Journey Timeline */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#172033]">Recovery Journey Timeline</h2>
        <StatusTimeline currentStatus={item.status} history={history} />
      </section>

      {/* Feature 10: Safe Campus Handover Points */}
      <section className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-[#00C9A7]" />
          <h2 className="text-lg font-bold text-[#172033]">Recommended Safe Campus Handover Desks</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {handoverLocations.map((loc) => (
            <div key={loc.id} className="p-4 rounded-lg border border-[#E5E7F2] bg-[#F7F7FF] space-y-1.5">
              <div className="text-sm font-semibold text-[#172033]">
                {lang === 'ta' ? loc.nameTa : loc.name}
              </div>
              <div className="text-xs text-[#4F5D75]">{loc.building}</div>
              <div className="text-xs font-mono-num text-[#6C5CE7]">{loc.deskHours}</div>
              <div className="text-xs text-[#4F5D75] pt-1">{loc.instructions}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
