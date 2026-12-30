import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Flame, Lock, Sparkles, Trophy, Zap } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function BadgesPage() {
  const { user, notify } = useApp();
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState<'all' | 'unlocked'>('all');

  useEffect(() => {
    apiFetch('/api/community/badges')
      .then(setData)
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  if (!data) {
    return <div className="p-10 text-center text-midnight-muted">Loading badges & challenges...</div>;
  }

  const badges = (data.badges || []).filter((b: any) =>
    filter === 'unlocked' ? b.unlocked : true
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl">Badges & Challenges</h1>
          <p className="text-sm text-midnight-muted">
            Unlock hexagonal achievement badges, complete daily sprints, and track XP history
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              filter === 'all'
                ? 'bg-accent-purple text-white border-accent-purple shadow-glow'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            Show All Badges
          </button>
          <button
            onClick={() => setFilter('unlocked')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              filter === 'unlocked'
                ? 'bg-accent-purple text-white border-accent-purple shadow-glow'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            Unlocked Only
          </button>
        </div>
      </div>

      {/* Challenges Row */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {(data.challenges || []).map((ch: any) => {
          const pct = Math.min(100, Math.round((ch.progress / Math.max(1, ch.target_count)) * 100));
          return (
            <div
              key={ch.id}
              className={`p-4 rounded-2xl border space-y-2.5 ${
                ch.completed
                  ? 'bg-emerald-500/10 border-emerald-500/35'
                  : 'bg-midnight-card border-midnight-border'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-accent-cyan/15 text-accent-cyan">
                  {ch.challenge_type}
                </span>
                <span className="text-xs font-bold text-amber-400">+{ch.xp_reward} XP</span>
              </div>
              <h3 className="font-display font-bold text-sm">{ch.title}</h3>
              <p className="text-[11px] text-midnight-muted">{ch.description}</p>
              <div className="w-full h-2 rounded-full bg-midnight-bg overflow-hidden">
                <div
                  className={`h-full rounded-full ${ch.completed ? 'bg-emerald-400' : 'bg-accent-purple'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px]">
                <span>
                  {ch.progress} / {ch.target_count}
                </span>
                <span className={ch.completed ? 'text-emerald-400 font-semibold' : 'text-midnight-muted'}>
                  {ch.completed ? 'Claimed ✓' : `${pct}%`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Hexagonal Badges Showcase (YOURE Badges UI inspired) */}
      <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
        {badges.map((b: any) => (
          <div
            key={b.id}
            className={`relative p-5 rounded-3xl border text-center flex flex-col items-center justify-between space-y-3 transition ${
              b.unlocked
                ? 'bg-gradient-to-b from-accent-purple/20 via-midnight-card to-midnight-card border-accent-purple/50 shadow-glow'
                : 'bg-midnight-card/70 border-midnight-border opacity-75'
            }`}
          >
            <div
              className={`w-20 h-20 hex-badge flex items-center justify-center ${
                b.unlocked
                  ? 'bg-gradient-to-br from-accent-cyan via-accent-purple to-indigo-600 text-white'
                  : 'bg-midnight-elevated text-midnight-muted'
              }`}
            >
              {b.unlocked ? (
                b.category === 'streak' ? (
                  <Flame className="w-8 h-8" />
                ) : b.category === 'ai' ? (
                  <Sparkles className="w-8 h-8" />
                ) : (
                  <Trophy className="w-8 h-8" />
                )
              ) : (
                <Lock className="w-7 h-7" />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="font-display font-bold text-base uppercase tracking-wide">
                {b.title}
              </h3>
              <p className="text-xs text-midnight-muted">{b.description}</p>
            </div>

            <div className="w-full pt-2 space-y-2">
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-accent-cyan">+{b.xp_reward} XP</span>
                <span>{b.unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
              </div>
              <div
                className={`w-full py-1.5 rounded-xl text-[11px] font-bold ${
                  b.unlocked
                    ? 'bg-accent-purple text-white'
                    : 'bg-midnight-bg border border-midnight-border text-midnight-muted'
                }`}
              >
                {b.unlocked ? `RANK ${b.current_rank}/${b.max_rank}` : `RANK 0/${b.max_rank}`}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* XP History */}
      <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Zap className="w-4 h-4 text-accent-purple" /> XP Transaction History
          </h2>
          <span className="text-xs font-semibold text-accent-cyan">
            Total: {user?.xp || 0} XP · Level {user?.level || 1}
          </span>
        </div>
        <div className="divide-y divide-midnight-border">
          {(data.xp_history || []).map((t: any) => (
            <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <p className="font-medium">{t.description}</p>
                <p className="text-[10px] text-midnight-muted uppercase">{t.activity_type}</p>
              </div>
              <span className="font-bold text-emerald-400">+{t.xp_amount} XP</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
