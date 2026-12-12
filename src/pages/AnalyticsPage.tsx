import React, { useEffect, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { CAMPUS_LOCATIONS, ITEM_CATEGORIES, t } from '../i18n/translations.ts';
import type { Language } from '../types.ts';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
);

interface AnalyticsPageProps {
  lang: Language;
}

interface AnalyticsData {
  dataSource: string;
  summary: {
    totalLost: number;
    totalFound: number;
    totalRecovered: number;
    pendingClaims: number;
    rejectedClaims: number;
    recoveryRate: number;
    avgRecoveryHours: number;
  };
  categoryBreakdown: Array<{ name: string; count: number }>;
  locationBreakdown: Array<{ name: string; count: number }>;
  monthlyTrends: Array<{ month: string; lost: number; found: number; recovered: number }>;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ lang }) => {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [category, setCategory] = useState('all');
  const [location, setLocation] = useState('all');

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (category !== 'all') params.set('category', category);
      if (location !== 'all') params.set('location', location);

      const res = await fetch(`/api/analytics?${params.toString()}`);
      const json = await res.json();
      setData(json);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [dateFrom, dateTo, category, location]);

  const summary = data?.summary;
  const hasRecords = (summary?.totalLost ?? 0) + (summary?.totalFound ?? 0) > 0;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'analyticsTitle')}</h1>
          <p className="text-sm text-[#4F5D75] mt-1">
            Historical recovery metrics computed directly from live PostgreSQL records (no synthetic forecasts).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDateFrom('');
            setDateTo('');
            setCategory('all');
            setLocation('all');
          }}
          className="text-xs font-semibold text-[#6C5CE7] hover:underline cursor-pointer self-start sm:self-auto"
        >
          Reset Filters
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E5E7F2] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#4F5D75] mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#4F5D75] mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#4F5D75] mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 bg-white"
          >
            <option value="all">All Categories</option>
            {ITEM_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#4F5D75] mb-1">Campus Location</label>
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full text-sm border border-[#D8DCF0] rounded-lg px-3 py-2 bg-white"
          >
            <option value="all">All Locations</option>
            {CAMPUS_LOCATIONS.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total Lost', val: summary?.totalLost ?? 0, color: 'text-[#172033]' },
          { label: 'Total Found', val: summary?.totalFound ?? 0, color: 'text-[#4F8CFF]' },
          { label: 'Recovered', val: summary?.totalRecovered ?? 0, color: 'text-[#008C74]' },
          { label: 'Pending Claims', val: summary?.pendingClaims ?? 0, color: 'text-[#6C5CE7]' },
          { label: 'Rejected Claims', val: summary?.rejectedClaims ?? 0, color: 'text-red-600' },
          { label: 'Recovery Rate', val: `${summary?.recoveryRate ?? 0}%`, color: 'text-[#6C5CE7]' },
          {
            label: 'Avg Recovery Time',
            val: summary?.avgRecoveryHours ? `${summary.avgRecoveryHours}h` : '—',
            color: 'text-[#172033]',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E5E7F2] rounded-xl p-4">
            <div className="text-[11px] text-[#4F5D75]">{kpi.label}</div>
            <div className={`font-mono-num text-xl font-bold mt-1 ${kpi.color}`}>{kpi.val}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-8 text-sm text-[#4F5D75]">
          Loading Chart.js analytics...
        </div>
      ) : !hasRecords ? (
        <div className="bg-white border border-[#E5E7F2] rounded-xl p-12 text-center text-sm text-[#4F5D75]">
          No historical item records match the selected date, category, or location filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Monthly Trend Line Chart */}
          <div className="lg:col-span-7 bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#172033]">Historical Monthly Reporting & Recovery Trends</h2>
              <p className="text-xs text-[#4F5D75]">Aggregated from item event dates in PostgreSQL.</p>
            </div>
            <div className="h-72">
              <Line
                data={{
                  labels: data!.monthlyTrends.map((m) => m.month),
                  datasets: [
                    {
                      label: 'Lost Reports',
                      data: data!.monthlyTrends.map((m) => m.lost),
                      borderColor: '#6C5CE7',
                      backgroundColor: 'rgba(108, 92, 231, 0.15)',
                      tension: 0.3,
                    },
                    {
                      label: 'Found Reports',
                      data: data!.monthlyTrends.map((m) => m.found),
                      borderColor: '#4F8CFF',
                      backgroundColor: 'rgba(79, 140, 255, 0.15)',
                      tension: 0.3,
                    },
                    {
                      label: 'Recovered',
                      data: data!.monthlyTrends.map((m) => m.recovered),
                      borderColor: '#00C9A7',
                      backgroundColor: 'rgba(0, 201, 167, 0.15)',
                      tension: 0.3,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom' } },
                  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                }}
              />
            </div>
          </div>

          {/* Categories Doughnut */}
          <div className="lg:col-span-5 bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#172033]">Frequently Reported Categories</h2>
              <p className="text-xs text-[#4F5D75]">Distribution across active campus reports.</p>
            </div>
            <div className="h-72 flex items-center justify-center">
              <Doughnut
                data={{
                  labels: data!.categoryBreakdown.map((c) => c.name),
                  datasets: [
                    {
                      data: data!.categoryBreakdown.map((c) => c.count),
                      backgroundColor: [
                        '#6C5CE7',
                        '#4F8CFF',
                        '#00C9A7',
                        '#172033',
                        '#8E82EE',
                        '#7BA8FF',
                        '#94A3B8',
                      ],
                      borderWidth: 1,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom' } },
                }}
              />
            </div>
          </div>

          {/* Campus Locations Bar Chart */}
          <div className="lg:col-span-12 bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#172033]">Campus Location Hotspots</h2>
              <p className="text-xs text-[#4F5D75]">Total lost and found reports recorded per campus building or zone.</p>
            </div>
            <div className="h-64">
              <Bar
                data={{
                  labels: data!.locationBreakdown.map((l) => l.name),
                  datasets: [
                    {
                      label: 'Reports Logged',
                      data: data!.locationBreakdown.map((l) => l.count),
                      backgroundColor: '#4F8CFF',
                      borderRadius: 6,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
