import React, { useEffect, useState } from 'react';
import { Bell, KeyRound, Moon, Save, ShieldAlert, Sun, User as UserIcon } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

const AVATARS = ['🎓', '🦊', '🦉', '🦁', '🦋', '🚀', '🧠', '⚡', '🐉', '🌟'];

export function ProfileSettingsPage({ initialTab = 'profile' }: { initialTab?: 'profile' | 'settings' }) {
  const { user, theme, setThemeMode, refreshUser, logout, notify } = useApp();
  const [tab, setTab] = useState<'profile' | 'settings'>(initialTab);
  const [categories, setCategories] = useState<any[]>([]);

  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarEmoji, setAvatarEmoji] = useState(user?.avatar_emoji || '🎓');
  const [preferredSubjects, setPreferredSubjects] = useState<string[]>(
    user?.preferences?.preferred_subjects || []
  );
  const [preferredDifficulty, setPreferredDifficulty] = useState(
    user?.preferences?.preferred_difficulty || 'intermediate'
  );
  const [reminderFreq, setReminderFreq] = useState(
    user?.preferences?.reminder_frequency || 'daily'
  );
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>(
    user?.preferences?.notification_preferences || {}
  );
  const [aiOverride, setAiOverride] = useState(
    user?.preferences?.ai_provider_override || ''
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    apiFetch<any[]>('/api/quizzes/categories').then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setBio(user.bio || '');
      setAvatarEmoji(user.avatar_emoji || '🎓');
      setPreferredSubjects(user.preferences?.preferred_subjects || []);
      setPreferredDifficulty(user.preferences?.preferred_difficulty || 'intermediate');
      setReminderFreq(user.preferences?.reminder_frequency || 'daily');
      setNotifPrefs(user.preferences?.notification_preferences || {});
      setAiOverride(user.preferences?.ai_provider_override || '');
    }
  }, [user]);

  const saveProfile = async () => {
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          bio,
          avatar_emoji: avatarEmoji,
          preferred_subjects: preferredSubjects,
          preferred_difficulty: preferredDifficulty,
          theme,
          reminder_frequency: reminderFreq,
          notification_preferences: notifPrefs,
          ai_provider_override: aiOverride || null,
        }),
      });
      await refreshUser();
      notify('Profile and preferences saved!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const deactivateAccount = async () => {
    if (!window.confirm('Are you sure you want to deactivate your account?')) return;
    try {
      await apiFetch('/api/auth/account', { method: 'DELETE' });
      logout();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-purple to-accent-cyan flex items-center justify-center text-3xl shadow-glow">
            {avatarEmoji}
          </div>
          <div>
            <h1 className="font-display font-bold text-2xl">{user.name}</h1>
            <p className="text-xs text-midnight-muted">
              @{user.username} · Level {user.level} · {user.xp} XP · {user.role}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('profile')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
              tab === 'profile'
                ? 'bg-accent-purple text-white border-accent-purple'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            Profile
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
              tab === 'settings'
                ? 'bg-accent-purple text-white border-accent-purple'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            Settings & Security
          </button>
        </div>
      </div>

      {tab === 'profile' ? (
        <div className="p-6 rounded-2xl bg-midnight-card border border-midnight-border space-y-5">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-accent-cyan" /> Personal Information & Subjects
          </h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-midnight-muted mb-1">Display Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-midnight-muted mb-1">Preferred Difficulty</label>
              <select
                value={preferredDifficulty}
                onChange={(e) => setPreferredDifficulty(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-midnight-muted mb-1">Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-midnight-muted mb-2">Avatar Badge</label>
            <div className="flex flex-wrap gap-2">
              {AVATARS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setAvatarEmoji(em)}
                  className={`w-10 h-10 rounded-xl text-xl border transition ${
                    avatarEmoji === em
                      ? 'bg-accent-purple/25 border-accent-purple'
                      : 'bg-midnight-bg border-midnight-border'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-midnight-muted mb-2">Preferred Learning Subjects</label>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => {
                const active = preferredSubjects.includes(c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setPreferredSubjects((prev) =>
                        active ? prev.filter((x) => x !== c.name) : [...prev, c.name]
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? 'bg-accent-cyan/15 border-accent-cyan text-accent-cyan'
                        : 'bg-midnight-bg border-midnight-border text-midnight-muted'
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={saveProfile}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white text-xs font-semibold shadow-glow"
          >
            <Save className="w-4 h-4" /> Save Profile
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Theme & Notifications */}
          <div className="p-6 rounded-2xl bg-midnight-card border border-midnight-border space-y-5">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Bell className="w-4 h-4 text-accent-cyan" /> Theme, Reminders & AI Provider
            </h2>

            <div className="flex items-center justify-between p-4 rounded-xl bg-midnight-bg border border-midnight-border">
              <div>
                <p className="text-sm font-semibold">Application Theme</p>
                <p className="text-xs text-midnight-muted">Switch between Midnight Academia and Light Mode</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setThemeMode('dark')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    theme === 'dark' ? 'bg-accent-purple text-white border-accent-purple' : 'border-midnight-border'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
                <button
                  onClick={() => setThemeMode('light')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    theme === 'light' ? 'bg-accent-purple text-white border-accent-purple' : 'border-midnight-border'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Learning Reminder Schedule</label>
                <select
                  value={reminderFreq}
                  onChange={(e) => setReminderFreq(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
                >
                  <option value="daily">Daily Reminder</option>
                  <option value="weekly">Weekly Digest</option>
                  <option value="off">Disabled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Preferred AI Engine</label>
                <select
                  value={aiOverride}
                  onChange={(e) => setAiOverride(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
                >
                  <option value="">Auto (Best Available)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                  <option value="groq">Groq</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {[
                ['achievements', 'Achievement Unlocks'],
                ['xp_rewards', 'XP & Level Ups'],
                ['multiplayer_invites', 'Multiplayer Invitations'],
                ['streak_reminders', 'Daily Streak Alerts'],
              ].map(([k, label]) => (
                <label
                  key={k}
                  className="flex items-center justify-between p-3 rounded-xl bg-midnight-bg border border-midnight-border text-xs cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs[k] ?? true)}
                    onChange={(e) => setNotifPrefs((prev) => ({ ...prev, [k]: e.target.checked }))}
                    className="accent-accent-purple"
                  />
                </label>
              ))}
            </div>

            <button
              onClick={saveProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent-purple text-white text-xs font-semibold"
            >
              <Save className="w-4 h-4" /> Save Preferences
            </button>
          </div>

          {/* Password Change */}
          <form
            onSubmit={changePassword}
            className="p-6 rounded-2xl bg-midnight-card border border-midnight-border space-y-4"
          >
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" /> Change Password
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              />
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-midnight-bg border border-midnight-border hover:border-accent-cyan text-xs font-semibold"
            >
              Update Password
            </button>
          </form>

          {user.role !== 'admin' && (
            <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                <div>
                  <p className="text-sm font-semibold text-rose-300">Deactivate Account</p>
                  <p className="text-xs text-rose-200/70">Disable access and pause all learning activity.</p>
                </div>
              </div>
              <button
                onClick={deactivateAccount}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Request Deletion
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
