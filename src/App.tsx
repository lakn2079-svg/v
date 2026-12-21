import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  FolderKanban,
  GraduationCap,
  Users,
  BookUp,
  RotateCcw,
  BarChart3,
  Bell,
  Shield,
  Settings,
  UserCircle,
  LogOut,
  Menu,
  X,
  Search,
  Globe,
} from 'lucide-react';
import type { AppNotification, Language, SafeUser } from './types/library';
import { apiRequest, setAuthToken } from './lib/api';
import { t } from './lib/i18n';
import { SchoolCrest } from './components/SchoolCrest';
import { LoginPage } from './components/LoginPage';
import { ToastBanner } from './components/UIPrimitives';
import { DashboardView } from './components/views/DashboardView';
import { BooksView } from './components/views/BooksView';
import { CategoriesView, StudentsView, TeachersView } from './components/views/MembersView';
import { BorrowingsView, ReturnsView } from './components/views/BorrowingsReturnsView';
import { ReportsView } from './components/views/ReportsView';
import {
  NotificationsView,
  SettingsProfileView,
  UsersView,
} from './components/views/AdminSettingsView';

type ViewId =
  | 'dashboard'
  | 'books'
  | 'categories'
  | 'students'
  | 'teachers'
  | 'borrowings'
  | 'returns'
  | 'reports'
  | 'notifications'
  | 'users'
  | 'settings'
  | 'profile';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [booting, setBooting] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [view, setView] = useState<ViewId>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const dict = t(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    apiRequest<{ initialized: boolean }>('/api/auth/status')
      .then((res) => setInitialized(res.initialized))
      .catch(() => setInitialized(false))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    apiRequest<AppNotification[]>('/api/notifications')
      .then((list) => setUnreadCount(list.filter((n) => !n.isRead).length))
      .catch(() => {});
  }, [user, refreshKey]);

  const notify = (type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout failure
    }
    setAuthToken(null);
    setUser(null);
    setView('dashboard');
    setGlobalQuery('');
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] text-sm text-[#163A5F]">
        {dict.loading}
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        initialized={initialized}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'en' ? 'km' : 'en'))}
        onAuthenticated={(authenticatedUser, becameInit) => {
          setInitialized(becameInit);
          setUser(authenticatedUser);
          setView('dashboard');
        }}
      />
    );
  }

  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'admin' || user.role === 'librarian';

  const navItems: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }>; visible: boolean }> = [
    { id: 'dashboard', label: dict.navDashboard, icon: LayoutDashboard, visible: true },
    { id: 'books', label: dict.navBooks, icon: BookOpen, visible: true },
    { id: 'categories', label: dict.navCategories, icon: FolderKanban, visible: isStaff },
    { id: 'students', label: dict.navStudents, icon: GraduationCap, visible: isStaff },
    { id: 'teachers', label: dict.navTeachers, icon: Users, visible: isStaff },
    { id: 'borrowings', label: dict.navBorrowings, icon: BookUp, visible: true },
    { id: 'returns', label: dict.navReturns, icon: RotateCcw, visible: isStaff },
    { id: 'reports', label: dict.navReports, icon: BarChart3, visible: isStaff },
    { id: 'notifications', label: dict.navNotifications, icon: Bell, visible: true },
    { id: 'users', label: dict.navUsers, icon: Shield, visible: isAdmin },
    { id: 'settings', label: dict.navSettings, icon: Settings, visible: isAdmin },
    { id: 'profile', label: dict.navProfile, icon: UserCircle, visible: true },
  ];

  const currentNav = navItems.find((n) => n.id === view);

  return (
    <div className="min-h-screen flex bg-[#F5F7FA]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F2B47]/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Navy Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#163A5F] text-white flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolCrest className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-tight truncate">{dict.schoolName}</p>
              <p className="text-[11px] text-[#F4C542] truncate mt-0.5">
                {lang === 'km' ? 'បណ្ណាល័យ' : 'Library Portal'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-white/70 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {navItems
            .filter((n) => n.visible)
            .map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span className="ml-auto text-[11px] font-semibold text-[#F4C542] tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-white/75 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{dict.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#163A5F] hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-[#163A5F] truncate whitespace-nowrap">
              {currentNav?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:flex relative w-56 lg:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  if (e.target.value.trim() && view !== 'books') {
                    setView('books');
                  }
                }}
                placeholder={dict.globalSearch}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-[#F5F7FA] text-[#163A5F] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'km' : 'en'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#163A5F] hover:bg-[#EAF3FA] transition-colors whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{lang === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setView('notifications')}
              className="relative p-2 rounded-lg text-slate-600 hover:text-[#163A5F] hover:bg-[#EAF3FA] transition-colors"
              aria-label={dict.navNotifications}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E74C3C] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setView('profile')}
              className="hidden sm:flex items-center gap-2.5 pl-2 ml-1 border-l border-slate-200 text-left"
            >
              <div className="w-8 h-8 rounded-lg bg-[#EAF3FA] text-[#163A5F] font-semibold text-xs flex items-center justify-center shrink-0">
                {(user.fullName || 'U').slice(0, 1).toUpperCase()}
              </div>
              <div className="hidden lg:block leading-tight">
                <p className="text-xs font-semibold text-[#163A5F] whitespace-nowrap">
                  {lang === 'km' ? user.fullNameKm || user.fullName : user.fullName}
                </p>
                <p className="text-[11px] text-slate-500 whitespace-nowrap">{dict.roles[user.role]}</p>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {view === 'dashboard' && (
            <DashboardView
              user={user}
              lang={lang}
              onNavigate={(v) => setView(v as ViewId)}
              onNotify={notify}
              refreshKey={refreshKey}
            />
          )}
          {view === 'books' && (
            <BooksView
              user={user}
              lang={lang}
              globalQuery={globalQuery}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'categories' && isStaff && (
            <CategoriesView
              lang={lang}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'students' && isStaff && (
            <StudentsView
              lang={lang}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'teachers' && isStaff && (
            <TeachersView
              lang={lang}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'borrowings' && (
            <BorrowingsView
              user={user}
              lang={lang}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'returns' && isStaff && (
            <ReturnsView
              lang={lang}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'reports' && isStaff && (
            <ReportsView lang={lang} onNotify={notify} />
          )}
          {view === 'notifications' && (
            <NotificationsView
              lang={lang}
              onNotify={notify}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {view === 'users' && isAdmin && (
            <UsersView currentUser={user} lang={lang} onNotify={notify} />
          )}
          {view === 'settings' && isAdmin && (
            <SettingsProfileView
              user={user}
              lang={lang}
              mode="settings"
              onUserUpdated={setUser}
              onNotify={notify}
            />
          )}
          {view === 'profile' && (
            <SettingsProfileView
              user={user}
              lang={lang}
              mode="profile"
              onUserUpdated={setUser}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
