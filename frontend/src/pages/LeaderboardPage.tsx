import React, { useCallback, useEffect, useState } from 'react';
import { Check, Flame, Trophy, UserPlus, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function LeaderboardPage() {
  const { notify } = useApp();
  const [scope, setScope] = useState<'global' | 'friends' | 'weekly' | 'monthly' | 'subject'>('global');
  const [categories, setCategories] = useState<any[]>([]);
  const [categoryId, setCategoryId] = useState<string>('');
  const [entries, setEntries] = useState<any[]>([]);
  const [friendsData, setFriendsData] = useState<any>({ friends: [], incoming_requests: [], suggestions: [] });

  useEffect(() => {
    apiFetch<any[]>('/api/quizzes/categories').then((cats) => {
      setCategories(cats);
      if (cats.length > 0) setCategoryId(String(cats[0].id));
    });
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const params = new URLSearchParams({ scope });
      if (scope === 'subject' && categoryId) params.set('category_id', categoryId);
      const [lb, fr] = await Promise.all([
        apiFetch<any[]>(`/api/community/leaderboard?${params.toString()}`),
        apiFetch<any>('/api/community/friends'),
      ]);
      setEntries(lb);
      setFriendsData(fr);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  }, [scope, categoryId, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const sendRequest = async (uid: number) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/community/friends/request/${uid}`, {
        method: 'POST',
      });
      notify(res.message, 'success');
      loadAll();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const respondRequest = async (fid: number, accept: boolean) => {
    try {
      await apiFetch(`/api/community/friends/respond/${fid}?accept=${accept}`, {
        method: 'POST',
      });
      notify(accept ? 'Friend added!' : 'Request declined', 'info');
      loadAll();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl flex items-center gap-2.5">
            <Trophy className="w-7 h-7 text-amber-400" /> Leaderboards & Friends
          </h1>
          <p className="text-sm text-midnight-muted">
            Compare rankings globally, with friends, by time window, or by subject
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['global', 'friends', 'weekly', 'monthly', 'subject'] as const).map((sc) => (
            <button
              key={sc}
              onClick={() => setScope(sc)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize border transition ${
                scope === sc
                  ? 'bg-accent-purple text-white border-accent-purple shadow-glow'
                  : 'bg-midnight-card border-midnight-border text-midnight-muted'
              }`}
            >
              {sc}
            </button>
          ))}
        </div>
      </div>

      {scope === 'subject' && (
        <div className="flex items-center gap-3">
          <span className="text-xs text-midnight-muted">Subject Filter:</span>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-midnight-card border border-midnight-border text-xs"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Leaderboard Table */}
        <div className="lg:col-span-8 rounded-2xl bg-midnight-card border border-midnight-border overflow-hidden">
          <div className="p-4 border-b border-midnight-border flex items-center justify-between">
            <h2 className="font-display font-bold text-base capitalize">{scope} Rankings</h2>
            <span className="text-xs text-midnight-muted">{entries.length} learners ranked</span>
          </div>
          <div className="divide-y divide-midnight-border">
            {entries.length === 0 ? (
              <p className="p-8 text-center text-xs text-midnight-muted">
                No ranking entries for this filter yet.
              </p>
            ) : (
              entries.map((e) => (
                <div
                  key={e.user_id}
                  className={`px-5 py-3.5 flex items-center justify-between ${
                    e.is_me ? 'bg-accent-purple/15' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-display font-bold text-sm ${
                        e.rank === 1
                          ? 'bg-amber-400 text-slate-950'
                          : e.rank === 2
                          ? 'bg-slate-300 text-slate-950'
                          : e.rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-midnight-bg text-midnight-muted'
                      }`}
                    >
                      #{e.rank}
                    </span>
                    <span className="w-9 h-9 rounded-full bg-midnight-elevated flex items-center justify-center text-lg">
                      {e.avatar_emoji}
                    </span>
                    <div>
                      <p className="text-sm font-semibold">
                        {e.name}{' '}
                        {e.is_me && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-cyan/20 text-accent-cyan ml-1">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-midnight-muted">
                        @{e.username} · Lv.{e.level} · {e.badge_count} badges
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display font-bold text-base text-accent-cyan">{e.score} XP</p>
                    <p className="text-[11px] text-amber-400 inline-flex items-center gap-1">
                      <Flame className="w-3 h-3" /> {e.streak_days}d
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Friends & Requests Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          {friendsData.incoming_requests.length > 0 && (
            <div className="p-4 rounded-2xl bg-midnight-card border border-accent-cyan/40 space-y-3">
              <h3 className="font-display font-bold text-sm">Incoming Requests</h3>
              {friendsData.incoming_requests.map((r: any) => (
                <div key={r.friendship_id} className="flex items-center justify-between text-xs">
                  <span>
                    {r.avatar_emoji} {r.name}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => respondRequest(r.friendship_id, true)}
                      className="p-1.5 rounded-lg bg-emerald-500 text-slate-950"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="p-4 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-accent-cyan" /> Connected Friends ({friendsData.friends.length})
            </h3>
            {friendsData.friends.length === 0 ? (
              <p className="text-xs text-midnight-muted">Add learners below to compare scores.</p>
            ) : (
              friendsData.friends.map((f: any) => (
                <div key={f.user_id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-midnight-bg/60">
                  <span>
                    {f.avatar_emoji} {f.name}
                  </span>
                  <span className="font-semibold text-accent-purple">{f.xp} XP</span>
                </div>
              ))
            )}
          </div>

          <div className="p-4 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
            <h3 className="font-display font-bold text-sm">Discover Learners</h3>
            {friendsData.suggestions.map((s: any) => (
              <div key={s.user_id} className="flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold">
                    {s.avatar_emoji} {s.name}
                  </p>
                  <p className="text-[10px] text-midnight-muted">Lv.{s.level} · {s.xp} XP</p>
                </div>
                <button
                  onClick={() => sendRequest(s.user_id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-midnight-bg border border-midnight-border hover:border-accent-cyan text-[11px]"
                >
                  <UserPlus className="w-3 h-3" /> Add
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
