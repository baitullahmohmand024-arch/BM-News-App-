import React, { useState } from 'react';
import {
  BarChart3,
  FilePenLine,
  Flame,
  Globe,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  Share2,
  Sun,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import type { AuthState, ScreenId, ThemeMode, UiLanguage } from '../shared/types';

interface NavItem {
  id: ScreenId;
  labelEn: string;
  labelUr: string;
  group: 'Newsroom' | 'Studio' | 'Distribution' | 'System';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelEn: 'Dashboard', labelUr: 'ڈیش بورڈ', group: 'Newsroom', icon: LayoutDashboard },
  { id: 'global-news', labelEn: 'Global News', labelUr: 'عالمی خبریں', group: 'Newsroom', icon: Globe },
  { id: 'trending', labelEn: 'Trending News', labelUr: 'ٹرینڈنگ خبریں', group: 'Newsroom', icon: Flame },
  { id: 'analysis', labelEn: 'News Analysis', labelUr: 'تجزیہ', group: 'Newsroom', icon: BarChart3 },
  { id: 'post-studio', labelEn: 'AI Post Studio', labelUr: 'پوسٹ اسٹوڈیو', group: 'Studio', icon: FilePenLine },
  { id: 'graphics', labelEn: 'Graphic References', labelUr: 'گرافکس اسٹوڈیو', group: 'Studio', icon: ImageIcon },
  { id: 'facebook', labelEn: 'Facebook Connection', labelUr: 'فیس بک کنکشن', group: 'Distribution', icon: Share2 },
  { id: 'history', labelEn: 'Publishing History', labelUr: 'اشاعت کی تاریخ', group: 'Distribution', icon: History },
  { id: 'settings', labelEn: 'Settings', labelUr: 'ترتیبات', group: 'System', icon: Settings },
];

const MOBILE_PRIMARY_TABS: ScreenId[] = ['dashboard', 'global-news', 'trending', 'post-studio'];

interface AppShellProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  uiLang: UiLanguage;
  authState: AuthState;
  onOpenAuth: () => void;
  onLogout: () => void;
  onRefreshDiscovery: () => void;
  discoveryRunning: boolean;
  offline: boolean;
  globalPaused: boolean;
  children: React.ReactNode;
}

export function AppShell({
  activeScreen,
  onNavigate,
  theme,
  onToggleTheme,
  uiLang,
  authState,
  onOpenAuth,
  onLogout,
  onRefreshDiscovery,
  discoveryRunning,
  offline,
  globalPaused,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeScreen) ?? NAV_ITEMS[0];
  const groups: NavItem['group'][] = ['Newsroom', 'Studio', 'Distribution', 'System'];

  const handleSelect = (id: ScreenId) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#0F172A] transition-colors duration-200 dark:bg-[#0B1220] dark:text-[#F1F5F9]">
      {/* Desktop Editorial Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#0D1628] lg:flex">
        <div className="flex h-16 items-center border-b border-[#E2DFD7] px-6 dark:border-white/10">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="font-serif text-xl font-bold tracking-tight text-[#0B1220] whitespace-nowrap dark:text-[#C9A24D]"
          >
            BM NEWS
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Main navigation">
          {groups.map((group) => (
            <div key={group}>
              <p className="px-3 pb-2 text-[11px] font-medium tracking-wider text-slate-400 dark:text-slate-500">
                {group}
              </p>
              <ul className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeScreen;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#F1EFEA] text-[#0B1220] dark:bg-[#162238] dark:text-[#C9A24D]'
                            : 'text-slate-600 hover:bg-[#F8F7F4] hover:text-[#0B1220] dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className={uiLang === 'ur' ? 'font-urdu text-sm leading-none' : 'truncate'}>
                          {uiLang === 'ur' ? item.labelUr : item.labelEn}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E2DFD7] p-4 dark:border-white/10 space-y-2.5">
          {authState.authenticated && authState.user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  {authState.user.name}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {authState.user.role === 'admin' ? 'Administrator' : 'Editor'}
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="flex h-8 w-8 shrink-0 items-center justify-center text-slate-500 transition-colors hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex w-full items-center justify-center gap-2 border border-[#E2DFD7] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#9A7424] hover:text-[#9A7424] dark:border-white/15 dark:text-slate-200 dark:hover:border-[#C9A24D] dark:hover:text-[#C9A24D]"
            >
              <UserCheck className="h-3.5 w-3.5" />
              {authState.needsFirstRunSetup ? 'Setup Admin Account' : 'Editor Sign In'}
            </button>
          )}
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{globalPaused ? 'Automation paused' : '15m cloud schedule'}</span>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 text-slate-600 transition-colors hover:text-[#0B1220] dark:text-slate-300 dark:hover:text-[#C9A24D]"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer for All 9 Screens */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-[280px] max-w-[85vw] flex-col border-r border-[#E2DFD7] bg-white pt-safe pb-safe dark:border-white/10 dark:bg-[#0D1628]">
            <div className="flex h-14 items-center justify-between border-b border-[#E2DFD7] px-5 dark:border-white/10">
              <span className="font-serif text-lg font-bold text-[#0B1220] dark:text-[#C9A24D]">
                BM NEWS
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex h-10 w-10 items-center justify-center text-slate-500 dark:text-slate-300"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {groups.map((group) => (
                <div key={group}>
                  <p className="px-3 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {group}
                  </p>
                  <ul className="space-y-0.5">
                    {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                      const Icon = item.icon;
                      const active = item.id === activeScreen;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelect(item.id)}
                            className={`flex min-h-[44px] w-full items-center gap-3 px-3 py-2 text-sm font-medium ${
                              active
                                ? 'bg-[#F1EFEA] text-[#0B1220] dark:bg-[#162238] dark:text-[#C9A24D]'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{uiLang === 'ur' ? item.labelUr : item.labelEn}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="border-t border-[#E2DFD7] p-4 dark:border-white/10 flex items-center justify-between gap-2">
              {authState.authenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setDrawerOpen(false);
                  }}
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  Sign out ({authState.user?.name})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenAuth();
                  }}
                  className="text-xs font-semibold text-[#9A7424] dark:text-[#C9A24D]"
                >
                  {authState.needsFirstRunSetup ? 'Setup Admin' : 'Editor Sign In'}
                </button>
              )}
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex h-10 w-10 items-center justify-center text-slate-600 dark:text-slate-300"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[252px]">
        {/* Clean Single-Row Top Bar (follows 15% mobile sticky cap & 3-zone clarity) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#E2DFD7] bg-[#F8F7F4]/95 px-4 pt-safe backdrop-blur-xs dark:border-white/10 dark:bg-[#0B1220]/95 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center text-[#0F172A] dark:text-slate-200 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-serif text-lg font-bold tracking-tight text-[#0B1220] whitespace-nowrap dark:text-[#C9A24D] lg:hidden">
              BM NEWS
            </span>
            <h1 className="hidden truncate font-serif text-xl font-semibold text-[#0F172A] dark:text-[#F1F5F9] lg:block">
              {uiLang === 'ur' ? currentNav.labelUr : currentNav.labelEn}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={onRefreshDiscovery}
              disabled={discoveryRunning || offline}
              className="inline-flex items-center gap-2 bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#162238] disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${discoveryRunning ? 'animate-spin' : ''}`} />
              <span>{discoveryRunning ? 'Syncing…' : 'Sync News'}</span>
            </button>
          </div>
        </header>

        {offline && (
          <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300 lg:px-8">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              You are currently offline. Showing cached newsroom stories where available. Scheduled backend discovery continues independently on the cloud server.
            </span>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 pb-24 lg:px-8 lg:py-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Compact Mobile Bottom Thumb Navigation (Capacitor/Android friendly) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex h-14 items-center justify-around border-t border-[#E2DFD7] bg-white/95 pb-safe backdrop-blur-xs dark:border-white/10 dark:bg-[#0D1628]/95 lg:hidden"
        aria-label="Mobile navigation"
      >
        {MOBILE_PRIMARY_TABS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeScreen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active
                  ? 'text-[#9A7424] dark:text-[#C9A24D]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[68px]">
                {id === 'dashboard'
                  ? 'Home'
                  : id === 'global-news'
                    ? 'Global'
                    : id === 'trending'
                      ? 'Trending'
                      : 'Studio'}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
