import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Fingerprint } from 'lucide-react';
import { PrivacyShieldEditor, type MaskRegionDraft } from '../components/PrivacyShieldEditor.tsx';
import { VoiceReporter, type VoiceExtractedFields } from '../components/VoiceReporter.tsx';
import { CAMPUS_LOCATIONS, ITEM_CATEGORIES, t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { DuplicateCandidate, Language, UserProfile } from '../types.ts';

interface ReportItemPageProps {
  reportType: 'lost' | 'found';
  lang: Language;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}

export const ReportItemPage: React.FC<ReportItemPageProps> = ({
  reportType,
  lang,
  user,
  onNavigate,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(ITEM_CATEGORIES[0]);
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [location, setLocation] = useState<string>(CAMPUS_LOCATIONS[0]);
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [identifyingFeatures, setIdentifyingFeatures] = useState('');
  const [stickers, setStickers] = useState('');
  const [patterns, setPatterns] = useState('');
  const [uniqueMarks, setUniqueMarks] = useState('');
  const [reportedViaVoice, setReportedViaVoice] = useState(false);

  const [publicImageDataUrl, setPublicImageDataUrl] = useState('');
  const [originalImageDataUrl, setOriginalImageDataUrl] = useState('');
  const [privacyRegions, setPrivacyRegions] = useState<MaskRegionDraft[]>([]);

  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [duplicateChecked, setDuplicateChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#172033]">Sign in required to submit a report</h1>
        <p className="text-sm text-[#4F5D75]">
          CampusFind links every report to a verified student or staff account for secure ownership tracking.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="px-5 py-2.5 rounded-lg bg-[#6C5CE7] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const handleVoiceExtract = (fields: VoiceExtractedFields) => {
    if (fields.title) setTitle(fields.title);
    if (fields.category) setCategory(fields.category);
    if (fields.color) setColor(fields.color);
    if (fields.brand) setBrand(fields.brand);
    if (fields.location) setLocation(fields.location);
    if (fields.description) setDescription(fields.description);
    setReportedViaVoice(true);
  };

const runDuplicateCheck = async () => {
  if (!title.trim() || !category.trim()) {
    setError('Please enter at least the item title and category before checking duplicates.');
    return;
  }

  setError('Checking duplicates...');

  try {
    const res = await apiFetch<{ duplicates: DuplicateCandidate[] }>(
      '/api/items/check-duplicates',
      {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          title: title.trim(),
          category: category.trim(),
          color: color.trim(),
          brand: brand.trim(),
          location: location.trim(),
          eventDate,
          description: description.trim(),
        }),
      }
    );

    const foundList = Array.isArray(res?.duplicates) ? res.duplicates : [];
    setDuplicates(foundList);
    setDuplicateChecked(true);
    setError(`Check completed! Found ${foundList.length} matches.`);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const isNetworkDrop =
      !rawMsg ||
      /load failed|failed to fetch|networkerror|network request failed/i.test(rawMsg);

    setError(
      isNetworkDrop
        ? 'Network connection failed while checking duplicates ("Load failed"). Please check your connection or try again—you can also submit your report directly.'
        : rawMsg
    );
  }
};
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!duplicateChecked) {
      setSubmitting(true);
      try {
        const res = await apiFetch<{ duplicates: DuplicateCandidate[] }>('/api/items/check-duplicates', {
          method: 'POST',
          body: JSON.stringify({
            reportType,
            title,
            category,
            color,
            brand,
            location,
            eventDate,
            description,
          }),
        });
        setDuplicates(res.duplicates || []);
        setDuplicateChecked(true);
        if ((res.duplicates || []).length > 0) {
          setSubmitting(false);
          return; // Show duplicate candidates first; user can still confirm submission
        }
      } catch {
        // Proceed if duplicate check fails
      }
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ item: { id: number } }>('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          title,
          category,
          color,
          brand,
          location,
          eventDate,
          description,
          identifyingFeatures,
          stickers,
          patterns,
          uniqueMarks,
          publicImageDataUrl,
          originalImageDataUrl,
          privacyRegions,
          reportedViaVoice,
          language: lang,
        }),
      });
      onNavigate(`/items/${res.item.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">
            {reportType === 'lost' ? t(lang, 'reportLostTitle') : t(lang, 'reportFoundTitle')}
          </h1>
          <p className="text-sm text-[#4F5D75] mt-1">
            {reportType === 'found'
              ? 'Registering a found item earns +25 Recovery Points and creates a QR Digital Passport.'
              : 'Provide accurate details and fingerprint markers to activate Smart Item Matching.'}
          </p>
        </div>

        <div className="flex items-center p-1 bg-white border border-[#E5E7F2] rounded-lg text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/report/lost')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              reportType === 'lost' ? 'bg-[#6C5CE7] text-white' : 'text-[#4F5D75]'
            }`}
          >
            Lost Item
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/report/found')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              reportType === 'found' ? 'bg-[#00C9A7] text-[#172033]' : 'text-[#4F5D75]'
            }`}
          >
            Found Item
          </button>
        </div>
      </div>

      {/* Feature 4: Voice Reporting */}
      <VoiceReporter lang={lang} onExtract={handleVoiceExtract} />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#172033]">Item Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172033] mb-1">Item Name / Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDuplicateChecked(false);
                }}
                placeholder="e.g. Silver MacBook Air 13-inch"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setDuplicateChecked(false);
                }}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 bg-white"
              >
                {ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Primary Color *</label>
              <input
                type="text"
                required
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Navy Blue, Silver, Matte Black"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Brand / Make</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Apple, Casio, Aura Audio"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Campus Location *</label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 bg-white"
              >
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">
                {reportType === 'lost' ? 'Date Lost *' : 'Date Found *'}
              </label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172033] mb-1">Description *</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe where on campus it was seen, sleeve/case details, and general condition."
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#6C5CE7]"
              />
            </div>
          </div>
        </div>

        {/* Feature 3: Smart Item Fingerprint Fields */}
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Fingerprint className="w-5 h-5 text-[#6C5CE7]" />
            <div>
              <h2 className="text-base font-semibold text-[#172033]">Smart Item Fingerprint Markers</h2>
              <p className="text-xs text-[#4F5D75]">
                Unique marks remain private to you and staff for ownership verification and smart matching.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Stickers / Decals</label>
              <input
                type="text"
                value={stickers}
                onChange={(e) => setStickers(e.target.value)}
                placeholder="e.g. Geometric triangle sticker"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1">Surface Pattern / Texture</label>
              <input
                type="text"
                value={patterns}
                onChange={(e) => setPatterns(e.target.value)}
                placeholder="e.g. Pebbled leather, woven fabric"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172033] mb-1">
                Private Identifying Marks / Serial Suffix (Confidential)
              </label>
              <input
                type="text"
                value={uniqueMarks}
                onChange={(e) => {
                  setUniqueMarks(e.target.value);
                  setIdentifyingFeatures(e.target.value);
                }}
                placeholder="e.g. Small scratch on left hinge, initials inside flap"
                className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2"
              />
            </div>
          </div>
        </div>

        {/* Feature 7: Privacy Shield */}
        <PrivacyShieldEditor
          lang={lang}
          onChange={(payload) => {
            setPublicImageDataUrl(payload.publicImageDataUrl);
            setOriginalImageDataUrl(payload.originalImageDataUrl);
            setPrivacyRegions(payload.regions);
          }}
        />

        {/* Feature 9: Duplicate Detection Alert */}
        {duplicates.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-amber-900">{t(lang, 'duplicateWarning')}</h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  We found existing active report(s) with similar attributes. Review them before continuing, or submit anyway if this is a distinct item.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {duplicates.map((d) => (
                <div
                  key={d.existingItemId}
                  className="bg-white border border-amber-200 rounded-lg p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#172033]">
                      {d.title}{' '}
                      <span className="font-mono-num text-xs text-amber-700">({d.similarityScore}% similar)</span>
                    </div>
                    <div className="text-xs text-[#4F5D75]">
                      {d.location} · {d.eventDate} · Matched: {d.matchedAttributes.join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/items/${d.existingItemId}`)}
                    className="text-xs font-semibold text-[#6C5CE7] hover:underline shrink-0 cursor-pointer"
                  >
                    Review Item
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              alert('Button clicked!');
              runDuplicateCheck();
         }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#D8DCF0] bg-white text-[#172033] hover:border-[#6C5CE7] cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[#4F8CFF]" />
            <span>Check for Duplicates First</span>
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-lg text-sm font-semibold bg-[#6C5CE7] hover:bg-[#5B4BD6] text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Saving & Running Smart Match...'
              : duplicateChecked && duplicates.length > 0
                ? 'Confirm & Submit Report Anyway'
                : t(lang, 'submitReport')}
          </button>
        </div>
      </form>
    </div>
  );
};
