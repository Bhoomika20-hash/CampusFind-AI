import React from 'react';
import {
  Bell,
  History,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Search,
  ShieldCheck,
  User as UserIcon,
  Waypoints,
} from 'lucide-react';
import { t } from '../i18n/translations.ts';
import type { Language, UserProfile } from '../types.ts';

interface LayoutShellProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  user: UserProfile | null;
  lang: Language;
  onToggleLang: (lang: Language) => void;
  unreadCount: number;
  onLogout: () => void;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  currentPath,
  onNavigate,
  user,
  lang,
  onToggleLang,
  unreadCount,
  onLogout,
  children,
}) => {
  const isLanding = currentPath === '/';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7FF] text-[#172033]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E5E7F2]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element Brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-xl font-bold tracking-tight text-[#172033] hover:text-[#6C5CE7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, 'brand')}
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4F5D75]">
            <button
              type="button"
              onClick={() => onNavigate('/browse')}
              className={`hover:text-[#172033] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                currentPath.startsWith('/browse') || currentPath.startsWith('/items/')
                  ? 'text-[#6C5CE7] border-b-2 border-[#6C5CE7]'
                  : ''
              }`}
            >
              {t(lang, 'navBrowse')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/report/lost')}
              className={`hover:text-[#172033] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                currentPath.startsWith('/report')
                  ? 'text-[#6C5CE7] border-b-2 border-[#6C5CE7]'
                  : ''
              }`}
            >
              {t(lang, 'navReport')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/assistant')}
              className={`hover:text-[#172033] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                currentPath === '/assistant'
                  ? 'text-[#6C5CE7] border-b-2 border-[#6C5CE7]'
                  : ''
              }`}
            >
              {t(lang, 'navAssistant')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/analytics')}
              className={`hover:text-[#172033] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                currentPath === '/analytics'
                  ? 'text-[#6C5CE7] border-b-2 border-[#6C5CE7]'
                  : ''
              }`}
            >
              {t(lang, 'navAnalytics')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/claims')}
              className={`hover:text-[#172033] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                currentPath === '/claims'
                  ? 'text-[#6C5CE7] border-b-2 border-[#6C5CE7]'
                  : ''
              }`}
            >
              {t(lang, 'navClaims')}
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6C5CE7] hover:bg-[#5B4BD6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(lang, 'dashboard')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6C5CE7] hover:bg-[#5B4BD6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(lang, 'signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Sub-Toolbar (placed below header per Top Bar Contract) */}
      {!isLanding && (
        <div className="bg-white border-b border-[#E5E7F2]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPath === '/dashboard' ? 'bg-[#6C5CE7]/10 text-[#6C5CE7]' : 'text-[#4F5D75] hover:bg-[#F7F7FF]'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>{t(lang, 'dashboard')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/report/lost')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPath === '/report/lost' ? 'bg-[#6C5CE7]/10 text-[#6C5CE7]' : 'text-[#4F5D75] hover:bg-[#F7F7FF]'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Report Lost</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/report/found')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPath === '/report/found' ? 'bg-[#00C9A7]/12 text-[#008C74]' : 'text-[#4F5D75] hover:bg-[#F7F7FF]'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Report Found</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/browse')}
                className={`md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPath === '/browse' ? 'bg-[#6C5CE7]/10 text-[#6C5CE7]' : 'text-[#4F5D75] hover:bg-[#F7F7FF]'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Browse</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/timeline')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPath === '/timeline' ? 'bg-[#6C5CE7]/10 text-[#6C5CE7]' : 'text-[#4F5D75] hover:bg-[#F7F7FF]'
                }`}
              >
                <Waypoints className="w-3.5 h-3.5" />
                <span>Timeline</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPath === '/history' ? 'bg-[#6C5CE7]/10 text-[#6C5CE7]' : 'text-[#4F5D75] hover:bg-[#F7F7FF]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>History</span>
              </button>
              {(user?.role === 'staff' || user?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    currentPath === '/admin' ? 'bg-[#172033] text-white' : 'text-[#172033] hover:bg-[#F7F7FF]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin Desk</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center p-0.5 bg-[#F7F7FF] border border-[#E5E7F2] rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => onToggleLang('en')}
                  className={`px-2 py-1 rounded font-medium cursor-pointer ${
                    lang === 'en' ? 'bg-white text-[#172033] shadow-xs' : 'text-[#4F5D75]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLang('ta')}
                  className={`px-2 py-1 rounded font-medium cursor-pointer ${
                    lang === 'ta' ? 'bg-white text-[#172033] shadow-xs' : 'text-[#4F5D75]'
                  }`}
                >
                  தமிழ்
                </button>
              </div>

              {user && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('/notifications')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#4F5D75] hover:bg-[#F7F7FF] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{unreadCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/profile')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#172033] hover:bg-[#F7F7FF] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#6C5CE7]" />
                    <span className="max-w-[120px] truncate">{user.fullName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    title="Sign Out"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#4F5D75] hover:text-red-600 hover:bg-red-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#E5E7F2] bg-white mt-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#4F5D75]">
          <div className="space-y-1">
            <div className="font-semibold text-[#172033]">CampusFind Smart Item Recovery System</div>
            <div>Centralized university lost and found recovery platform with verified campus desk handovers.</div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onNavigate('/browse')} className="hover:text-[#172033] cursor-pointer">
              Browse Items
            </button>
            <button type="button" onClick={() => onNavigate('/assistant')} className="hover:text-[#172033] cursor-pointer">
              Recovery Assistant
            </button>
            <button type="button" onClick={() => onNavigate('/analytics')} className="hover:text-[#172033] cursor-pointer">
              Analytics
            </button>
            <button type="button" onClick={() => onNavigate('/history')} className="hover:text-[#172033] cursor-pointer">
              Recovery History
            </button>
            <div className="flex items-center gap-1.5 border-l border-[#E5E7F2] pl-4">
              <button
                type="button"
                onClick={() => onToggleLang('en')}
                className={`cursor-pointer ${lang === 'en' ? 'font-semibold text-[#6C5CE7]' : ''}`}
              >
                English
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onToggleLang('ta')}
                className={`cursor-pointer ${lang === 'ta' ? 'font-semibold text-[#6C5CE7]' : ''}`}
              >
                தமிழ்
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
