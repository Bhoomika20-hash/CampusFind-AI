import React, { useEffect, useState } from 'react';
import { StatusTimeline } from '../components/StatusTimeline.tsx';
import { t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { CampusItem, Language, RecoveryHistoryEntry } from '../types.ts';

interface TimelinePageProps {
  lang: Language;
  onNavigate: (path: string) => void;
}

export const TimelinePage: React.FC<TimelinePageProps> = ({ lang, onNavigate }) => {
  const [items, setItems] = useState<CampusItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [history, setHistory] = useState<RecoveryHistoryEntry[]>([]);
  const [selectedItem, setSelectedItem] = useState<CampusItem | null>(null);

  useEffect(() => {
    apiFetch<{ items: CampusItem[] }>('/api/items')
      .then((res) => {
        const list = res.items || [];
        setItems(list);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    apiFetch<{ item: CampusItem; history: RecoveryHistoryEntry[] }>(`/api/items/${selectedId}`)
      .then((res) => {
        setSelectedItem(res.item);
        setHistory(res.history || []);
      })
      .catch(() => {});
  }, [selectedId]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'timelineTitle')}</h1>
          <p className="text-sm text-[#4F5D75] mt-1">
            Inspect end-to-end recovery lifecycle stages, current pending actions, and database timestamps.
          </p>
        </div>

        {items.length > 0 && (
          <select
            value={selectedId ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2 bg-white max-w-sm"
          >
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                #{it.id} · {it.title} ({it.status})
              </option>
            ))}
          </select>
        )}
      </div>

      {selectedItem ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF0FA]">
            <div>
              <div className="text-xs text-[#4F5D75]">
                {selectedItem.reportType.toUpperCase()} · {selectedItem.category} · {selectedItem.location}
              </div>
              <h2 className="text-xl font-bold text-[#172033] mt-0.5">{selectedItem.title}</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`/items/${selectedItem.id}`)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#6C5CE7] text-white cursor-pointer"
            >
              Open Full Passport
            </button>
          </div>

          <StatusTimeline currentStatus={selectedItem.status} history={history} />
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-8 text-sm text-[#4F5D75]">
          Select an item report to inspect its Recovery Journey Timeline.
        </div>
      )}
    </div>
  );
};
