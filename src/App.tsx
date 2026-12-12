import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { LayoutShell } from './components/LayoutShell.tsx';
import { apiFetch, setSessionToken } from './lib/api.ts';
import { auth, logOutFirebase } from './lib/firebase.ts';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { AuthPages } from './pages/AuthPages.tsx';
import { BrowseItemsPage } from './pages/BrowseItemsPage.tsx';
import { ClaimsPage } from './pages/ClaimsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ItemDetailsPage } from './pages/ItemDetailsPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import {
  NotificationsPage,
  ProfilePage,
  RecoveryHistoryPage,
} from './pages/ProfileAndNotificationsPages.tsx';
import { ReportItemPage } from './pages/ReportItemPage.tsx';
import { TimelinePage } from './pages/TimelinePage.tsx';
import type { Language, UserProfile } from './types.ts';

export default function App() {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const [unreadCount, setUnreadCount] = useState(0);

  const navigate = (nextPath: string) => {
    if (nextPath !== path) {
      window.history.pushState({}, '', nextPath);
      setPath(nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshProfile = async () => {
    try {
      const res = await apiFetch<{ user: UserProfile; unreadNotifications: number }>('/api/auth/me');
      setUser(res.user);
      setUnreadCount(res.unreadNotifications || 0);
      if (res.user.preferredLang) setLang(res.user.preferredLang);
    } catch {
      // Not signed in
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        await refreshProfile();
      }
    });
    return () => unsub();
  }, []);

  const handleAuthSuccess = async (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    if (loggedInUser.preferredLang) setLang(loggedInUser.preferredLang);
    await refreshProfile();
    navigate('/dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    try {
      await logOutFirebase();
    } catch {
      // Ignore if not Firebase session
    }
    setSessionToken(null);
    setUser(null);
    setUnreadCount(0);
    navigate('/');
  };

  const renderPage = () => {
    if (path === '/') {
      return <LandingPage lang={lang} onToggleLang={setLang} onNavigate={navigate} />;
    }
    if (path === '/login') {
      return <AuthPages mode="login" lang={lang} onSuccess={handleAuthSuccess} onNavigate={navigate} />;
    }
    if (path === '/register') {
      return <AuthPages mode="register" lang={lang} onSuccess={handleAuthSuccess} onNavigate={navigate} />;
    }
    if (path === '/dashboard') {
      if (!user) {
        return <AuthPages mode="login" lang={lang} onSuccess={handleAuthSuccess} onNavigate={navigate} />;
      }
      return <DashboardPage user={user} lang={lang} onNavigate={navigate} />;
    }
    if (path === '/report/lost') {
      return <ReportItemPage reportType="lost" lang={lang} user={user} onNavigate={navigate} />;
    }
    if (path === '/report/found') {
      return <ReportItemPage reportType="found" lang={lang} user={user} onNavigate={navigate} />;
    }
    if (path === '/browse') {
      return <BrowseItemsPage lang={lang} onNavigate={navigate} />;
    }
    if (path.startsWith('/items/')) {
      const id = Number(path.replace('/items/', '').split('?')[0]);
      return <ItemDetailsPage itemId={id} lang={lang} user={user} onNavigate={navigate} />;
    }
    if (path === '/assistant') {
      return <AssistantPage lang={lang} onNavigate={navigate} />;
    }
    if (path === '/claims') {
      return <ClaimsPage user={user} lang={lang} onNavigate={navigate} />;
    }
    if (path === '/timeline') {
      return <TimelinePage lang={lang} onNavigate={navigate} />;
    }
    if (path === '/analytics') {
      return <AnalyticsPage lang={lang} />;
    }
    if (path === '/admin') {
      return <AdminDashboardPage user={user} lang={lang} onNavigate={navigate} />;
    }
    if (path === '/profile') {
      return (
        <ProfilePage
          user={user}
          lang={lang}
          onUserUpdate={setUser}
          onToggleLang={setLang}
          onNavigate={navigate}
        />
      );
    }
    if (path === '/notifications') {
      return (
        <NotificationsPage
          user={user}
          lang={lang}
          onRefreshCount={refreshProfile}
          onNavigate={navigate}
        />
      );
    }
    if (path === '/history') {
      return <RecoveryHistoryPage lang={lang} onNavigate={navigate} />;
    }

    return <LandingPage lang={lang} onToggleLang={setLang} onNavigate={navigate} />;
  };

  return (
    <LayoutShell
      currentPath={path}
      onNavigate={navigate}
      user={user}
      lang={lang}
      onToggleLang={setLang}
      unreadCount={unreadCount}
      onLogout={handleLogout}
    >
      {renderPage()}
    </LayoutShell>
  );
}
