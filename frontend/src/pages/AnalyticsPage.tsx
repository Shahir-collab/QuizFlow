import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, getToken } from '../lib/api';
import { useApp } from '../context/AppContext';

export function AnalyticsPage() {
  const { notify } = useApp();
  const [days, setDays] = useState(0);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/analytics/performance?days=${days}`)
      .then(setData)
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [days, notify]);

  const downloadCsv = async () => {
    try {
      const res = await fetch('/api/analytics/export', {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'quizflow_analytics_report.csv';
      a.click();
      URL.revokeObjectURL(url);
      notify('Analytics CSV report downloaded!', 'success');
    } catch {
      notify('Failed to download report.', 'error');
    }
  };

  if (loading || !data) {
    return <div className="p-10 text-center text-midnight-muted">Loading learning analytics...</div>;
  }

  const k = data.kpis;
  const adaptive = data.adaptive;

  const kpiCards = [
    { label: 'Questions Answered', value: k.total_questions_answered, sub: 'Cumulative items', icon: FileText, color: 'bg-blue-500' },
    { label: 'Quizzes Taken', value: k.total_quizzes, sub: 'Completed sessions', icon: BookOpen, color: 'bg-emerald-500' },
    { label: 'Average Accuracy', value: `${k.average_accuracy}%`, sub: 'Overall mastery', icon: Target, color: 'bg-accent-purple' },
    { label: 'Highest Score', value: `${k.highest_score}%`, sub: 'Personal best', icon: Award, color: 'bg-amber-500' },
    { label: 'Study Minutes', value: k.study_minutes, sub: 'Active practice', icon: Clock, color: 'bg-pink-500' },
    { label: 'Trend Delta', value: `${k.improvement_delta >= 0 ? '+' : ''}${k.improvement_delta}%`, sub: 'Recent vs earlier', icon: TrendingUp, color: 'bg-cyan-500' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Range Filters (Thinklytics inspired) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl">Analytics & Adaptive Progress</h1>
          <p className="text-sm text-midnight-muted">
            Track performance trends, subject mastery, weak topics, and AI coach insights
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            [0, 'All Time'],
            [7, 'Last 7 Days'],
            [30, 'Last 30 Days'],
          ].map(([val, label]) => (
            <button
              key={val}
              onClick={() => setDays(Number(val))}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                days === Number(val)
                  ? 'bg-accent-purple text-white border-accent-purple'
                  : 'bg-midnight-card border-midnight-border text-midnight-muted'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition"
          >
            <Download className="w-3.5 h-3.5" /> Download Report
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="p-4 rounded-2xl bg-midnight-card border border-midnight-border space-y-2.5"
            >
              <div className={`w-9 h-9 rounded-xl ${c.color} text-white flex items-center justify-center`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <p className="font-display font-bold text-2xl">{c.value}</p>
                <p className="text-xs font-semibold text-midnight-text mt-0.5">{c.label}</p>
                <p className="text-[11px] text-midnight-muted">{c.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Charts Row */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Subject Performance Bar Chart */}
        <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
          <h2 className="font-display font-bold text-base">Performance by Subject</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subject_performance}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="subject" stroke="#94A3B8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151D32',
                    borderColor: 'rgba(139,92,246,0.4)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="accuracy" name="Accuracy %" fill="#8B5CF6" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quiz Progress Trend Area Chart */}
        <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
          <h2 className="font-display font-bold text-base">Accuracy Progress Over Time</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.progress_series}>
                <defs>
                  <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151D32',
                    borderColor: 'rgba(34,211,238,0.4)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="accuracy"
                  name="Accuracy %"
                  stroke="#22D3EE"
                  strokeWidth={2.5}
                  fill="url(#accGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* AI Performance Coach + Weak & Strong Topics + Learning Paths */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* AI Coach & Weak Topics */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-5 rounded-2xl bg-gradient-to-br from-accent-purple/20 via-midnight-card to-midnight-card border border-accent-purple/35 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Bot className="w-5 h-5 text-accent-cyan" /> AI Performance Coach
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-accent-purple/20 text-accent-purple font-semibold capitalize">
                Target: {adaptive.recommended_difficulty}
              </span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-midnight-text">
              {adaptive.coach_tips.map((tip: string, idx: number) => (
                <li key={idx} className="p-3 rounded-xl bg-midnight-bg/60 border border-midnight-border">
                  {tip}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm flex items-center gap-1.5 text-amber-400">
                  <AlertTriangle className="w-4 h-4" /> Weak Topics
                </h3>
                <Link to="/revision" className="text-[11px] text-accent-cyan hover:underline">
                  Revise Now →
                </Link>
              </div>
              {adaptive.weak_topics.length === 0 ? (
                <p className="text-xs text-midnight-muted">No weak topics detected yet.</p>
              ) : (
                adaptive.weak_topics.map((t: any) => (
                  <div
                    key={t.topic}
                    className="p-2.5 rounded-xl bg-midnight-bg/70 border border-midnight-border flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold">{t.topic}</p>
                      <p className="text-[10px] text-midnight-muted">{t.subject}</p>
                    </div>
                    <span className="font-bold text-rose-400">{t.accuracy}%</span>
                  </div>
                ))
              )}
            </div>

            <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
              <h3 className="font-display font-bold text-sm flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> Strong Topics
              </h3>
              {adaptive.strong_topics.length === 0 ? (
                <p className="text-xs text-midnight-muted">Complete quizzes to discover strengths.</p>
              ) : (
                adaptive.strong_topics.map((t: any) => (
                  <div
                    key={t.topic}
                    className="p-2.5 rounded-xl bg-midnight-bg/70 border border-midnight-border flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold">{t.topic}</p>
                      <p className="text-[10px] text-midnight-muted">{t.subject}</p>
                    </div>
                    <span className="font-bold text-emerald-400">{t.accuracy}%</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Structured Learning Paths (EduPortal inspired) */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-4">
          <h2 className="font-display font-bold text-base">Adaptive Learning Paths</h2>
          <div className="space-y-3">
            {adaptive.learning_paths.map((lp: any) => (
              <div
                key={lp.subject}
                className="p-4 rounded-2xl bg-midnight-bg/60 border border-midnight-border space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{lp.subject}</span>
                  <span className="text-xs font-bold text-accent-cyan">{lp.mastery_percent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-midnight-card overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(4, lp.mastery_percent)}%`,
                      backgroundColor: lp.color || '#8B5CF6',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-midnight-muted">
                  <span>Stage: {lp.current_stage}</span>
                  <span>{lp.questions_practiced} questions practiced</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
