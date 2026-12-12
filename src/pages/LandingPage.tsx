import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin, QrCode, Shield, Sparkles } from 'lucide-react';
import { ItemImageCard } from '../components/ItemImageCard.tsx';
import { t } from '../i18n/translations.ts';
import type { CampusItem, HandoverLocation, Language } from '../types.ts';

interface LandingPageProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  onNavigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ lang, onToggleLang, onNavigate }) => {
  const [recentItems, setRecentItems] = useState<CampusItem[]>([]);
  const [desks, setDesks] = useState<HandoverLocation[]>([]);
  const [stats, setStats] = useState({
    totalLost: 0,
    totalFound: 0,
    totalRecovered: 0,
    recoveryRate: 0,
  });

  useEffect(() => {
    fetch('/api/items')
      .then((r) => r.json())
      .then((d) => setRecentItems((d.items || []).slice(0, 4)))
      .catch(() => {});

    fetch('/api/analytics')
      .then((r) => r.json())
      .then((d) => {
        if (d.summary) setStats(d.summary);
      })
      .catch(() => {});

    fetch('/api/handover-locations')
      .then((r) => r.json())
      .then((d) => setDesks((d.locations || []).slice(0, 3)))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-20 pb-8">
      {/* Hero Split */}
      <section className="bg-white border-b border-[#E5E7F2]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-medium text-[#6C5CE7]">
                    {lang === 'ta'
                      ? 'பல்கலைக்கழக இழந்த & கிடைத்த பொருட்கள் மீட்பு மையம்'
                      : 'Centralized University Item Recovery Platform'}
                  </span>
                  <div className="flex items-center p-0.5 bg-[#F7F7FF] border border-[#E5E7F2] rounded-md text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLang('en')}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        lang === 'en' ? 'bg-white text-[#172033] font-semibold' : 'text-[#4F5D75]'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLang('ta')}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        lang === 'ta' ? 'bg-white text-[#172033] font-semibold' : 'text-[#4F5D75]'
                      }`}
                    >
                      தமிழ்
                    </button>
                  </div>
                </div>

                <h1
                  className="text-[clamp(2.2rem,4vw,3.35rem)] font-bold tracking-tight leading-[1.1] text-[#172033]"
                  style={{ textWrap: 'balance' }}
                >
                  {t(lang, 'heroTitle')}
                </h1>

                <p className="text-base text-[#4F5D75] leading-relaxed max-w-xl">
                  {t(lang, 'heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/report/lost')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#6C5CE7] text-white hover:bg-[#5B4BD6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t(lang, 'ctaReportLost')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/report/found')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#F7F7FF] text-[#172033] border border-[#D8DCF0] hover:border-[#00C9A7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t(lang, 'ctaReportFound')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/browse')}
                  className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-[#4F5D75] hover:text-[#172033] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t(lang, 'ctaBrowse')}</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-[#E5E7F2] bg-[#EEF0FA]">
                <img
                  src="/src/assets/images/hero_campus_recovery_1797088371666.jpg"
                  alt="Modern university student commons and campus atrium"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Live KPI Strip Below Hero Split */}
          <div className="mt-10 pt-8 border-t border-[#EEF0FA] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#172033]">
                {stats.totalLost}
              </div>
              <div className="text-xs text-[#4F5D75] mt-1">{t(lang, 'statLost')}</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#4F8CFF]">
                {stats.totalFound}
              </div>
              <div className="text-xs text-[#4F5D75] mt-1">{t(lang, 'statFound')}</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#00C9A7]">
                {stats.totalRecovered}
              </div>
              <div className="text-xs text-[#4F5D75] mt-1">{t(lang, 'statRecovered')}</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#6C5CE7]">
                {stats.recoveryRate}%
              </div>
              <div className="text-xs text-[#4F5D75] mt-1">{t(lang, 'statRate')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Numbered Architecture Capabilities */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#172033]">
              Built for accountable campus recovery
            </h2>
            <p className="text-sm text-[#4F5D75] mt-1.5 max-w-2xl">
              Every report flows through automated duplicate checks, privacy-masked uploads, weighted matching, and two-sided handover verification.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/assistant')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#6C5CE7] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open Recovery Assistant</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-2.5">
            <div className="font-mono-num text-xs font-semibold text-[#6C5CE7]">01.</div>
            <h3 className="text-base font-semibold text-[#172033]">Weighted Smart Matching</h3>
            <p className="text-sm text-[#4F5D75] leading-relaxed">
              Compares category, title overlap, color family, brand, location, date window, and unique marks using transparent percentages.
            </p>
          </div>
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-2.5">
            <div className="font-mono-num text-xs font-semibold text-[#4F8CFF]">02.</div>
            <h3 className="text-base font-semibold text-[#172033]">QR Digital Passports</h3>
            <p className="text-sm text-[#4F5D75] leading-relaxed">
              Generates unique Item Fingerprint IDs and scannable QR codes while keeping confidential identifying marks restricted.
            </p>
          </div>
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-2.5">
            <div className="font-mono-num text-xs font-semibold text-[#00C9A7]">03.</div>
            <h3 className="text-base font-semibold text-[#172033]">Privacy Shield Masking</h3>
            <p className="text-sm text-[#4F5D75] leading-relaxed">
              Blur or redact ID card numbers, phone numbers, and private addresses directly on canvas before public listing.
            </p>
          </div>
          <div className="bg-white border border-[#E5E7F2] rounded-xl p-6 space-y-2.5">
            <div className="font-mono-num text-xs font-semibold text-[#172033]">04.</div>
            <h3 className="text-base font-semibold text-[#172033]">Two-Sided Handover</h3>
            <p className="text-sm text-[#4F5D75] leading-relaxed">
              Staff verification generates a 48-hour handover code that both owner and staff/finder must validate at an approved desk.
            </p>
          </div>
        </div>
      </section>

      {/* Live Database Items */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-[#172033]">Recent Campus Reports</h2>
          <button
            type="button"
            onClick={() => onNavigate('/browse')}
            className="text-sm font-semibold text-[#6C5CE7] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all items
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {recentItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(`/items/${item.id}`)}
              className="group text-left bg-white border border-[#E5E7F2] rounded-xl overflow-hidden hover:border-[#6C5CE7]/60 transition-colors cursor-pointer"
            >
              <ItemImageCard src={item.publicImageUrl} alt={item.title} />
              <div className="p-4 space-y-2">
                <div className="text-xs text-[#4F5D75] flex items-center gap-1.5 truncate">
                  <span className={item.reportType === 'found' ? 'text-[#008C74] font-semibold' : 'text-[#6C5CE7] font-semibold'}>
                    {item.reportType === 'found' ? 'Found' : 'Lost'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{item.eventDate}</span>
                </div>
                <h3 className="text-sm font-semibold text-[#172033] line-clamp-1 group-hover:text-[#6C5CE7]">
                  {item.title}
                </h3>
                <div className="text-xs text-[#4F5D75] flex items-center justify-between pt-1">
                  <span className="truncate">{item.location}</span>
                  <span className="font-medium text-[#172033] shrink-0">{item.status}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Safe Handover Desks Spotlight */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white border border-[#E5E7F2] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 min-h-[240px]">
            <img
              src="/src/assets/images/handover_desk_campus_1797088372381.jpg"
              alt="University student services and security handover counter"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#008C74]">
                <Shield className="w-4 h-4" />
                <span>Authorized Campus Handover Points</span>
              </div>
              <h2 className="text-2xl font-bold text-[#172033]">
                Verified exchanges at supervised university desks
              </h2>
              <p className="text-sm text-[#4F5D75]">
                CampusFind never shares personal phone numbers or home addresses. All verified returns occur at staff-monitored campus counters.
              </p>
            </div>

            <div className="divide-y divide-[#EEF0FA]">
              {desks.map((d) => (
                <div key={d.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#172033] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#6C5CE7]" />
                      <span>{lang === 'ta' ? d.nameTa : d.name}</span>
                    </div>
                    <div className="text-xs text-[#4F5D75] mt-0.5">
                      {d.building} · {d.deskHours}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#008C74] shrink-0">
                    {d.securityLevel}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#172033] text-white hover:bg-[#23314D] transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Create Student Account</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/analytics')}
                className="text-xs font-semibold text-[#6C5CE7] hover:underline cursor-pointer"
              >
                Explore Live Recovery Analytics
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
