import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from '../lib/api';

export interface UserProfile {
  id: number;
  name: string;
  username: string;
  email: string;
  role: 'learner' | 'educator' | 'admin';
  account_status: string;
  avatar_emoji: string;
  profile_image?: string | null;
  bio: string;
  xp: number;
  level: number;
  level_progress: {
    level: number;
    xp: number;
    current_level_xp: number;
    next_level_xp: number;
  };
  streak_days: number;
  preferences: {
    preferred_subjects: string[];
    preferred_difficulty: string;
    theme: 'dark' | 'light';
    reminder_frequency: string;
    notification_preferences: Record<string, boolean>;
    ai_provider_override?: string | null;
  };
}

interface ToastItem {
  id: string;
  title: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  user: UserProfile | null;
  loadingAuth: boolean;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  setThemeMode: (mode: 'dark' | 'light') => void;
  refreshUser: () => Promise<void>;
  loginWithToken: (token: string, userData: UserProfile) => void;
  logout: () => void;
  notify: (title: string, type?: 'success' | 'error' | 'info') => void;
  unreadNotifications: number;
  refreshNotifications: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('quizflow_theme') as 'dark' | 'light') || 'dark';
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    localStorage.setItem('quizflow_theme', theme);
  }, [theme]);

  const notify = useCallback((title: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, title, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!getToken()) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const data = await apiFetch<{ unread_count: number }>('/api/community/notifications');
      setUnreadNotifications(data.unread_count || 0);
    } catch {
      // silent
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoadingAuth(false);
      return;
    }
    try {
      const me = await apiFetch<UserProfile>('/api/auth/me');
      setUser(me);
      if (me.preferences?.theme) {
        setTheme(me.preferences.theme);
      }
      await refreshNotifications();
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const loginWithToken = (token: string, userData: UserProfile) => {
    setToken(token);
    setUser(userData);
    if (userData.preferences?.theme) {
      setTheme(userData.preferences.theme);
    }
    refreshNotifications();
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setUnreadNotifications(0);
    notify('Signed out of QuizFlow', 'info');
  };

  const setThemeMode = async (mode: 'dark' | 'light') => {
    setTheme(mode);
    if (user) {
      try {
        await apiFetch('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ theme: mode }),
        });
      } catch {
        // ignore
      }
    }
  };

  const toggleTheme = () => {
    setThemeMode(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <AppContext.Provider
      value={{
        user,
        loadingAuth,
        theme,
        toggleTheme,
        setThemeMode,
        refreshUser,
        loginWithToken,
        logout,
        notify,
        unreadNotifications,
        refreshNotifications,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto px-4 py-3 rounded-xl border shadow-xl backdrop-blur-md text-sm font-medium flex items-center gap-2.5 transition-all ${
              t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                : t.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                : 'bg-midnight-card/95 border-accent-purple/40 text-midnight-text'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                t.type === 'success'
                  ? 'bg-accent-success'
                  : t.type === 'error'
                  ? 'bg-accent-error'
                  : 'bg-accent-cyan'
              }`}
            />
            <span>{t.title}</span>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
