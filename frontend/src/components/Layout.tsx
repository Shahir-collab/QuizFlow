import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookmarkCheck,
  Compass,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PenTool,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';

interface NotificationItem {
  id: number;
  title: string;
  message: string;
  link?: string;
  is_read: boolean;
  created_at?: string;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, theme, toggleTheme, logout, unreadNotifications, refreshNotifications } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const navigate = useNavigate();

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ items: NotificationItem[] }>('/api/community/notifications');
      setNotifications(data.items || []);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    if (notifOpen) {
      loadNotifications();
    }
  }, [notifOpen]);

  const markAllRead = async () => {
    await apiFetch('/api/community/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
    await loadNotifications();
  };

  const navSections = [
    {
      label: 'LEARN',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/explore', label: 'Explore Quizzes', icon: Compass },
        { to: '/ai-generator', label: 'AI Quiz Studio', icon: Sparkles },
        { to: '/builder', label: 'Custom Builder', icon: PenTool },
        { to: '/revision', label: 'Saved & Revision', icon: BookmarkCheck },
      ],
    },
    {
      label: 'COMPETE',
      items: [
        { to: '/multiplayer', label: 'Live Multiplayer', icon: Radio },
        { to: '/badges', label: 'Badges & Challenges', icon: Award },
        { to: '/leaderboard', label: 'Leaderboards', icon: Trophy },
      ],
    },
    {
      label: 'INSIGHTS',
      items: [
        { to: '/analytics', label: 'Analytics & Progress', icon: BarChart3 },
        { to: '/history', label: 'Quiz History', icon: History },
      ],
    },
    {
      label: 'SYSTEM',
      items: [
        { to: '/profile', label: 'Profile', icon: UserIcon },
        { to: '/settings', label: 'Settings', icon: Settings },
        ...(user?.role === 'admin'
          ? [{ to: '/admin', label: 'Admin Console', icon: ShieldCheck }]
          : []),
      ],
    },
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-midnight-card border-r border-midnight-border w-64 select-none">
      {/* Brand */}
      <div className="px-5 py-5 flex items-center justify-between border-b border-midnight-border">
        <Link to="/dashboard" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-purple to-accent-cyan flex items-center justify-center shadow-glow text-white font-display font-bold">
            Q
          </div>
          <div>
            <span className="font-display font-bold text-lg tracking-tight text-midnight-text">
              Quiz<span className="text-accent-cyan">Flow</span>
            </span>
            <p className="text-[10px] uppercase tracking-widest text-midnight-muted">
              Adaptive AI
            </p>
          </div>
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-midnight-elevated text-midnight-muted"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {navSections.map((section) => (
          <div key={section.label}>
            <div className="px-3 mb-1.5 text-[10px] font-semibold tracking-wider text-midnight-muted uppercase">
              {section.label}
            </div>
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-gradient-to-r from-accent-purple to-indigo-600 text-white shadow-glow'
                          : 'text-midnight-muted hover:text-midnight-text hover:bg-midnight-elevated'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom User & Theme */}
      <div className="p-3 border-t border-midnight-border space-y-2">
        <button
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm text-midnight-muted hover:text-midnight-text hover:bg-midnight-elevated transition"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? <Moon className="w-4 h-4 text-accent-purple" /> : <Sun className="w-4 h-4 text-accent-warning" />}
            <span>{theme === 'dark' ? 'Midnight Theme' : 'Light Theme'}</span>
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-midnight-elevated border border-midnight-border">
            Switch
          </span>
        </button>

        {user && (
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-midnight-elevated/70 border border-midnight-border">
            <Link to="/profile" className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-accent-purple/20 border border-accent-purple/40 flex items-center justify-center text-base shrink-0">
                {user.avatar_emoji || '🎓'}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate text-midnight-text">{user.name}</p>
                <p className="text-[11px] text-midnight-muted truncate">
                  Lv.{user.level} · {user.role}
                </p>
              </div>
            </Link>
            <button
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="p-1.5 rounded-lg text-midnight-muted hover:text-accent-error hover:bg-midnight-card transition"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-midnight-bg text-midnight-text">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-midnight-border bg-midnight-bg/85 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-midnight-card border border-midnight-border text-midnight-text"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-midnight-muted">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-midnight-card border border-midnight-border">
                <span className="w-2 h-2 rounded-full bg-accent-success animate-pulse" />
                Adaptive Engine Active
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {user && (
              <>
                <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{user.streak_days}d Streak</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-purple/15 border border-accent-purple/35 text-accent-purple text-xs font-semibold">
                  <Zap className="w-3.5 h-3.5" />
                  <span>{user.xp} XP</span>
                </div>
              </>
            )}

            <Link
              to="/ai-generator"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white text-xs font-semibold shadow-glow hover:opacity-95 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate AI Quiz</span>
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-xl bg-midnight-card border border-midnight-border text-midnight-muted hover:text-midnight-text transition"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-accent-error text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-midnight-card border border-midnight-border shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-midnight-border">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button
                      onClick={markAllRead}
                      className="text-xs text-accent-cyan hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-midnight-muted py-6 text-center">
                        You are all caught up!
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`p-2.5 rounded-xl border cursor-pointer transition ${
                            n.is_read
                              ? 'bg-midnight-bg/40 border-midnight-border opacity-75'
                              : 'bg-accent-purple/10 border-accent-purple/30'
                          }`}
                        >
                          <p className="text-xs font-semibold">{n.title}</p>
                          <p className="text-[11px] text-midnight-muted mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 bg-grid-pattern">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
