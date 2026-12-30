import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, History, TrendingUp } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function HistoryPage() {
  const { notify } = useApp();
  const [attempts, setAttempts] = useState<any[]>([]);
  const [compareQuizId, setCompareQuizId] = useState<number | null>(null);

  useEffect(() => {
    apiFetch<any[]>('/api/attempts/history')
      .then(setAttempts)
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  const groupedByQuiz = attempts.reduce((acc: Record<number, any[]>, a) => {
    acc[a.quiz_id] = acc[a.quiz_id] || [];
    acc[a.quiz_id].push(a);
    return acc;
  }, {});

  const repeatableQuizzes = Object.values(groupedByQuiz).filter((list) => list.length >= 2);
  const comparedAttempts = compareQuizId ? groupedByQuiz[compareQuizId] || [] : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl flex items-center gap-2.5">
          <History className="w-7 h-7 text-accent-purple" /> Quiz History & Attempt Comparison
        </h1>
        <p className="text-sm text-midnight-muted">
          Review past attempts and compare progression across retakes
        </p>
      </div>

      {repeatableQuizzes.length > 0 && (
        <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-accent-cyan" /> Compare Retake Attempts
            </h2>
            <select
              value={compareQuizId || ''}
              onChange={(e) => setCompareQuizId(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-1.5 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            >
              <option value="">Select a quiz with multiple attempts...</option>
              {repeatableQuizzes.map((list) => (
                <option key={list[0].quiz_id} value={list[0].quiz_id}>
                  {list[0].quiz_title} ({list.length} attempts)
                </option>
              ))}
            </select>
          </div>
          {comparedAttempts.length >= 2 && (
            <div className="grid sm:grid-cols-3 gap-3 pt-2">
              {comparedAttempts.map((a, idx) => (
                <div
                  key={a.attempt_id}
                  className="p-3.5 rounded-xl bg-midnight-bg border border-midnight-border space-y-1 text-xs"
                >
                  <p className="text-accent-cyan font-semibold">
                    {idx === 0 ? 'Latest Attempt' : `Attempt #${comparedAttempts.length - idx}`}
                  </p>
                  <p className="font-display font-bold text-lg">{a.accuracy}% Accuracy</p>
                  <p className="text-midnight-muted">
                    Score: {a.score}/{a.max_score} · {a.time_taken_seconds}s
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl bg-midnight-card border border-midnight-border overflow-hidden">
        <div className="divide-y divide-midnight-border">
          {attempts.length === 0 ? (
            <p className="p-10 text-center text-sm text-midnight-muted">
              No completed quiz attempts yet.
            </p>
          ) : (
            attempts.map((a) => (
              <Link
                key={a.attempt_id}
                to={`/results/${a.attempt_id}`}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-midnight-elevated/40 transition"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-sm sm:text-base">{a.quiz_title}</p>
                  <p className="text-xs text-midnight-muted flex items-center gap-3">
                    <span>{a.category_name}</span>
                    <span className="capitalize">{a.difficulty}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {a.time_taken_seconds}s
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-display font-bold text-base text-accent-cyan">{a.accuracy}%</p>
                    <p className="text-[11px] text-emerald-400">+{a.xp_earned} XP</p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-midnight-muted" />
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
