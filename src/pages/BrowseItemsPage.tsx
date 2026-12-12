import React, { useEffect, useState } from 'react';
import { Filter, Search, Shield } from 'lucide-react';
import { ItemImageCard } from '../components/ItemImageCard.tsx';
import { CAMPUS_LOCATIONS, ITEM_CATEGORIES, t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { CampusItem, Language } from '../types.ts';

interface BrowseItemsPageProps {
  lang: Language;
  onNavigate: (path: string) => void;
}

export const BrowseItemsPage: React.FC<BrowseItemsPageProps> = ({ lang, onNavigate }) => {
  const [items, setItems] = useState<CampusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [reportType, setReportType] = useState<'all' | 'lost' | 'found'>('all');
  const [category, setCategory] = useState('all');
  const [color, setColor] = useState('');
  const [location, setLocation] = useState('all');
  const [dateFrom, setDateFrom] = useState('');

  const loadItems = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (reportType !== 'all') params.set('reportType', reportType);
      if (category !== 'all') params.set('category', category);
      if (color.trim()) params.set('color', color.trim());
      if (location !== 'all') params.set('location', location);
      if (dateFrom) params.set('dateFrom', dateFrom);

      const res = await apiFetch<{ items: CampusItem[] }>(`/api/items?${params.toString()}`);
      setItems(res.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, [reportType, category, location, dateFrom]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'browseTitle')}</h1>
          <p className="text-sm text-[#4F5D75] mt-1">
            Search live campus records by name, color, category, location, and date.
          </p>
        </div>
        <div className="flex items-center p-1 bg-white border border-[#E5E7F2] rounded-lg text-xs shrink-0">
          {(['all', 'lost', 'found'] as const).map((typeOpt) => (
            <button
              key={typeOpt}
              type="button"
              onClick={() => setReportType(typeOpt)}
              className={`px-3 py-1.5 rounded-md font-semibold capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                reportType === typeOpt ? 'bg-[#6C5CE7] text-white' : 'text-[#4F5D75]'
              }`}
            >
              {typeOpt === 'all' ? 'All Items' : typeOpt}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadItems();
        }}
        className="bg-white border border-[#E5E7F2] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
      >
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#9AA4B8] absolute left-3 top-3" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search item name, brand, keywords..."
            className="w-full text-sm border border-[#D8DCF0] rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#6C5CE7]"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Categories</option>
          {ITEM_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 bg-white"
        >
          <option value="all">All Locations</option>
          {CAMPUS_LOCATIONS.map((loc) => (
            <option key={loc} value={loc}>{loc}</option>
          ))}
        </select>

        <input
          type="text"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          placeholder="Color filter..."
          className="text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 focus:outline-none focus:border-[#6C5CE7]"
        />

        <div className="flex gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="flex-1 min-w-0 text-sm border border-[#D8DCF0] rounded-lg px-2.5 py-2"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-lg bg-[#172033] text-white text-xs font-semibold hover:bg-[#23314D] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Apply</span>
          </button>
        </div>
      </form>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white border border-[#E5E7F2] rounded-xl h-72 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-12 text-center space-y-3">
          <div className="text-base font-semibold text-[#172033]">{t(lang, 'noItems')}</div>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setCategory('all');
              setLocation('all');
              setColor('');
              setDateFrom('');
              setReportType('all');
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#F7F7FF] border border-[#D8DCF0] text-[#172033] cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(`/items/${item.id}`)}
              className="group text-left bg-white border border-[#E5E7F2] rounded-xl overflow-hidden hover:border-[#6C5CE7] transition-colors cursor-pointer flex flex-col"
            >
              <ItemImageCard src={item.publicImageUrl} alt={item.title} />
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs text-[#4F5D75] flex items-center gap-1.5 truncate">
                    <span className={item.reportType === 'found' ? 'text-[#008C74] font-semibold' : 'text-[#6C5CE7] font-semibold'}>
                      {item.reportType.toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.color}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{item.eventDate}</span>
                  </div>
                  <h2 className="text-sm font-semibold text-[#172033] line-clamp-2 group-hover:text-[#6C5CE7]">
                    {item.title}
                  </h2>
                  <p className="text-xs text-[#4F5D75] line-clamp-2">{item.description}</p>
                </div>

                <div className="pt-2 border-t border-[#EEF0FA] flex items-center justify-between text-xs">
                  <span className="text-[#4F5D75] truncate">{item.location}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.hasPrivacyMask && (
                      <Shield className="w-3.5 h-3.5 text-[#008C74]" aria-label="Privacy Shield Protected" />
                    )}
                    <span className="font-semibold text-[#172033]">{item.status}</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
