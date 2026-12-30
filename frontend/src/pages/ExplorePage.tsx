import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  Flag,
  HelpCircle,
  Play,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function ExplorePage() {
  const { user, notify } = useApp();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<string>('');
  const [sort, setSort] = useState<string>('popular');
  const [mineOnly, setMineOnly] = useState(false);

  const [reportQuizId, setReportQuizId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('Inaccurate answer key');
  const [reportDetails, setReportDetails] = useState('');

  useEffect(() => {
    apiFetch('/api/quizzes/categories').then(setCategories).catch(() => {});
  }, []);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (categoryId) params.set('category_id', categoryId);
      if (difficulty) params.set('difficulty', difficulty);
      if (sort) params.set('sort', sort);
      if (mineOnly && user) params.set('mine', 'true');
      const data = await apiFetch<any[]>(`/api/quizzes?${params.toString()}`);
      setQuizzes(data);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, difficulty, sort, mineOnly, user, notify]);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportQuizId) return;
    try {
      await apiFetch(`/api/quizzes/${reportQuizId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      notify('Content report submitted to moderators.', 'success');
      setReportQuizId(null);
      setReportDetails('');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl">Explore Quizzes</h1>
          <p className="text-sm text-midnight-muted">
            Discover community & educator-crafted assessments across 11 disciplines
          </p>
        </div>
        {user && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMineOnly(false)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                !mineOnly
                  ? 'bg-accent-purple text-white border-accent-purple'
                  : 'bg-midnight-card border-midnight-border text-midnight-muted'
              }`}
            >
              Public Library
            </button>
            <button
              onClick={() => setMineOnly(true)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                mineOnly
                  ? 'bg-accent-purple text-white border-accent-purple'
                  : 'bg-midnight-card border-midnight-border text-midnight-muted'
              }`}
            >
              My Quizzes
            </button>
          </div>
        )}
      </div>

      {/* Search & Filters */}
      <div className="p-4 rounded-2xl bg-midnight-card border border-midnight-border grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-midnight-muted absolute left-3.5 top-3" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by keyword, topic, or title..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="md:col-span-3 px-3 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="md:col-span-2 px-3 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
        >
          <option value="">All Levels</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="md:col-span-2 px-3 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
        >
          <option value="popular">Most Popular</option>
          <option value="rating">Highest Rated</option>
          <option value="newest">Newest</option>
        </select>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setCategoryId('')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
            categoryId === ''
              ? 'bg-accent-cyan/15 border-accent-cyan text-accent-cyan'
              : 'bg-midnight-card border-midnight-border text-midnight-muted hover:text-midnight-text'
          }`}
        >
          All Subjects
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setCategoryId(String(c.id))}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
              categoryId === String(c.id)
                ? 'bg-accent-purple/20 border-accent-purple text-white'
                : 'bg-midnight-card border-midnight-border text-midnight-muted hover:text-midnight-text'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Quiz Grid */}
      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-midnight-card animate-pulse" />
          ))}
        </div>
      ) : quizzes.length === 0 ? (
        <div className="p-12 rounded-2xl bg-midnight-card border border-midnight-border text-center space-y-3">
          <p className="text-midnight-muted text-sm">No quizzes match your current filters.</p>
          <Link
            to="/ai-generator"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent-purple text-white text-xs font-semibold"
          >
            <Sparkles className="w-4 h-4" /> Generate one with AI
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {quizzes.map((qz) => (
            <div
              key={qz.id}
              className="rounded-2xl bg-midnight-card border border-midnight-border hover:border-accent-purple/50 transition p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-midnight-elevated border border-midnight-border text-accent-cyan">
                    {qz.category?.name || 'General'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {qz.is_ai_generated && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent-purple/15 text-accent-purple border border-accent-purple/30">
                        AI Generated
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-midnight-bg border border-midnight-border capitalize">
                      {qz.difficulty}
                    </span>
                  </div>
                </div>

                <h3 className="font-display font-bold text-lg leading-snug">{qz.title}</h3>
                <p className="text-xs text-midnight-muted line-clamp-2">{qz.description}</p>
              </div>

              <div className="space-y-3 pt-2 border-t border-midnight-border">
                <div className="flex items-center justify-between text-xs text-midnight-muted">
                  <span className="inline-flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" /> {qz.question_count} Qs
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {qz.time_limit_minutes}m
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {qz.play_count}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-current" /> {qz.avg_rating || 'New'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-midnight-muted truncate">
                    By {qz.creator?.avatar_emoji} {qz.creator?.name || 'Creator'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {user && (
                      <button
                        onClick={() => setReportQuizId(qz.id)}
                        className="p-2 rounded-xl bg-midnight-bg border border-midnight-border text-midnight-muted hover:text-accent-error"
                        title="Report content"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => navigate(`/quiz/${qz.id}`)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white text-xs font-semibold hover:opacity-95"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Start
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Report Modal */}
      {reportQuizId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitReport}
            className="w-full max-w-md rounded-2xl bg-midnight-card border border-midnight-border p-6 space-y-4"
          >
            <h3 className="font-display font-bold text-lg">Report Quiz Content</h3>
            <div>
              <label className="block text-xs text-midnight-muted mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              >
                <option>Inaccurate answer key</option>
                <option>Inappropriate or offensive content</option>
                <option>Broken media or formatting</option>
                <option>Spam / Duplicate quiz</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-midnight-muted mb-1">Additional Details</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe the issue..."
                className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportQuizId(null)}
                className="px-4 py-2 rounded-xl border border-midnight-border text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-accent-error text-white text-xs font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
