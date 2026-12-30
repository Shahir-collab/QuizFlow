import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BarChart3,
  BookOpen,
  Clock,
  Flame,
  PenTool,
  Play,
  Radio,
  Share2,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function DashboardPage() {
  const { user, notify } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/analytics/dashboard')
      .then(setData)
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [notify]);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 w-72 bg-midnight-card rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-midnight-card rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const m = data.metrics;
  const lp = m.level_progress;
  const levelPct = Math.min(
    100,
    Math.max(
      5,
      Math.round(
        ((lp.xp - lp.current_level_xp) /
          Math.max(1, lp.next_level_xp - lp.current_level_xp)) *
          100
      )
    )
  );

  const shareQuiz = (quizId: number) => {
    const url = `${window.location.origin}/quiz/${quizId}`;
    navigator.clipboard?.writeText(url);
    notify('Quiz link copied to clipboard!', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Top Greeting + Quick Action Header (QuizFlex style) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl">
            Welcome back, <span className="text-accent-cyan">{user?.name}</span>
          </h1>
          <p className="text-sm text-midnight-muted mt-1">
            Adaptive level:{' '}
            <span className="capitalize font-semibold text-accent-purple">
              {data.recommended_difficulty}
            </span>{' '}
            · Manage your quizzes and track mastery
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/analytics"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-midnight-card border border-midnight-border text-xs font-semibold hover:border-accent-cyan transition"
          >
            <BarChart3 className="w-4 h-4 text-accent-cyan" /> Analytics
          </Link>
          <Link
            to="/multiplayer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-midnight-card border border-midnight-border text-xs font-semibold hover:border-accent-purple transition"
          >
            <Radio className="w-4 h-4 text-emerald-400" /> Join Room
          </Link>
          <Link
            to="/builder"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-midnight-card border border-midnight-border text-xs font-semibold hover:border-accent-purple transition"
          >
            <PenTool className="w-4 h-4 text-amber-400" /> Create Custom
          </Link>
          <Link
            to="/ai-generator"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white text-xs font-semibold shadow-glow hover:opacity-95 transition"
          >
            <Sparkles className="w-4 h-4" /> + Generate AI Quiz
          </Link>
        </div>
      </div>

      {/* 4 Colorful KPI Stat Cards (QuizFlex inspired) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-600/25 via-midnight-card to-midnight-card border border-indigo-500/30 flex items-center justify-between">
          <div className="w-11 h-11 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs text-indigo-300 font-medium">Quizzes Taken</p>
            <p className="font-display font-bold text-2xl mt-0.5">{m.total_quizzes_attempted}</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-600/25 via-midnight-card to-midnight-card border border-emerald-500/30 flex items-center justify-between">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/25 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
            <Target className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs text-emerald-300 font-medium">Average Accuracy</p>
            <p className="font-display font-bold text-2xl mt-0.5">{m.average_accuracy}%</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-600/25 via-midnight-card to-midnight-card border border-amber-500/30 flex items-center justify-between">
          <div className="w-11 h-11 rounded-xl bg-amber-500/25 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs text-amber-300 font-medium">Best Score</p>
            <p className="font-display font-bold text-2xl mt-0.5">{m.highest_score}%</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-600/25 via-midnight-card to-midnight-card border border-purple-500/30 flex items-center justify-between">
          <div className="w-11 h-11 rounded-xl bg-purple-500/25 border border-purple-400/40 flex items-center justify-center text-purple-300">
            <Clock className="w-5 h-5" />
          </div>
          <div className="text-right">
            <p className="text-xs text-purple-300 font-medium">Learning Time</p>
            <p className="font-display font-bold text-2xl mt-0.5">{m.total_learning_minutes}m</p>
          </div>
        </div>
      </div>

      {/* Level Progress + Daily Challenge + Weekly Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Level & XP Card (Your Progress inspired) */}
        <div className="lg:col-span-5 rounded-2xl bg-midnight-card border border-midnight-border p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-accent-purple to-indigo-600 flex items-center justify-center font-display font-extrabold text-2xl text-white shadow-glow">
              {m.level}
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg">Level {m.level}</h2>
                <span className="text-xs text-accent-cyan font-semibold">
                  {lp.xp} / {lp.next_level_xp} XP
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-midnight-bg mt-2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent-purple to-accent-cyan transition-all"
                  style={{ width: `${levelPct}%` }}
                />
              </div>
              <div className="flex items-center gap-4 mt-2.5 text-xs text-midnight-muted">
                <span className="inline-flex items-center gap-1 text-accent-purple font-semibold">
                  <Zap className="w-3.5 h-3.5" /> {m.total_xp} Total XP
                </span>
                <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                  <Flame className="w-3.5 h-3.5" /> {m.streak_days} Day Streak
                </span>
              </div>
            </div>
          </div>

          {data.daily_challenge && (
            <div className="p-4 rounded-xl bg-midnight-bg/70 border border-midnight-border space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-cyan">
                  <Award className="w-4 h-4" /> Daily Challenge: {data.daily_challenge.title}
                </span>
                <span className="text-[11px] font-bold text-emerald-400">
                  +{data.daily_challenge.xp_reward} XP
                </span>
              </div>
              <p className="text-xs text-midnight-muted">{data.daily_challenge.description}</p>
              <div className="flex items-center justify-between text-[11px]">
                <span>
                  Progress: {data.daily_challenge.progress} / {data.daily_challenge.target_count}
                </span>
                <span className={data.daily_challenge.completed ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
                  {data.daily_challenge.completed ? 'Completed ✓' : 'In Progress'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Weekly Learning Activity Chart */}
        <div className="lg:col-span-7 rounded-2xl bg-midnight-card border border-midnight-border p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display font-bold text-base">Weekly Learning Activity</h2>
              <p className="text-xs text-midnight-muted">Daily XP & quiz engagement</p>
            </div>
            <Link to="/analytics" className="text-xs text-accent-cyan hover:underline">
              Full Analytics →
            </Link>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.weekly_activity}>
                <defs>
                  <linearGradient id="dashXpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151D32',
                    borderColor: 'rgba(139,92,246,0.4)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="xp"
                  name="XP Earned"
                  stroke="#8B5CF6"
                  strokeWidth={2.5}
                  fill="url(#dashXpGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recommended Quizzes + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Adaptive Recommended Quizzes */}
        <div className="lg:col-span-7 rounded-2xl bg-midnight-card border border-midnight-border p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base">Recommended For You</h2>
              <p className="text-xs text-midnight-muted">
                Curated by the Adaptive Learning Engine
              </p>
            </div>
            <Link to="/explore" className="text-xs text-accent-cyan hover:underline">
              Explore All →
            </Link>
          </div>

          <div className="space-y-3">
            {data.recommended_quizzes.map((qz: any) => (
              <div
                key={qz.id}
                className="p-4 rounded-2xl bg-midnight-bg/60 border border-midnight-border hover:border-accent-purple/50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{qz.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent-purple/15 text-accent-purple border border-accent-purple/30 capitalize">
                      {qz.difficulty}
                    </span>
                  </div>
                  <p className="text-xs text-midnight-muted">
                    {qz.category_name} · {qz.question_count} questions · {qz.time_limit_minutes}m ·{' '}
                    <span className="text-accent-cyan">{qz.reason}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => shareQuiz(qz.id)}
                    className="p-2 rounded-xl bg-midnight-card border border-midnight-border text-midnight-muted hover:text-midnight-text"
                    title="Share Quiz"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => navigate(`/quiz/${qz.id}`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-slate-950 font-semibold text-xs hover:bg-slate-200 transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" /> Take Quiz
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Quiz Activity */}
        <div className="lg:col-span-5 rounded-2xl bg-midnight-card border border-midnight-border p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base">Recent Activity</h2>
            <Link to="/history" className="text-xs text-accent-cyan hover:underline">
              History →
            </Link>
          </div>
          {data.recent_attempts.length === 0 ? (
            <p className="text-xs text-midnight-muted py-8 text-center">
              No attempts yet. Start any quiz to build your learning profile!
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_attempts.map((a: any) => (
                <Link
                  key={a.attempt_id}
                  to={`/results/${a.attempt_id}`}
                  className="block p-3.5 rounded-xl bg-midnight-bg/60 border border-midnight-border hover:border-accent-cyan/40 transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold truncate pr-2">{a.quiz_title}</span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        a.accuracy >= 80
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : a.accuracy >= 60
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {a.accuracy}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-midnight-muted mt-1">
                    <span>{a.category_name}</span>
                    <span>+{a.xp_earned} XP</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
