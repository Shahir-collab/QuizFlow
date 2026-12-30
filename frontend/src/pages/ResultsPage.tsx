import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Award,
  Bot,
  CheckCircle2,
  RotateCcw,
  Star,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { AITutorDrawer } from '../components/AITutorDrawer';

export function ResultsPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const { refreshUser, notify } = useApp();

  const [result, setResult] = useState<any>(location.state?.result || null);
  const [loading, setLoading] = useState(!location.state?.result);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [rated, setRated] = useState(false);

  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorContext, setTutorContext] = useState<{
    questionId?: number;
    questionText: string;
    explanation: string;
  }>({ questionText: '', explanation: '' });

  useEffect(() => {
    refreshUser();
    if (!result && attemptId) {
      apiFetch<any>(`/api/attempts/attempt/${attemptId}`)
        .then(setResult)
        .catch((err) => notify(err.message, 'error'))
        .finally(() => setLoading(false));
    }
  }, [attemptId]);

  const submitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    try {
      await apiFetch(`/api/quizzes/${result.quiz_id}/rate`, {
        method: 'POST',
        body: JSON.stringify({ rating, review_text: reviewText }),
      });
      setRated(true);
      notify('Thank you for rating this quiz!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (loading || !result) {
    return <div className="p-10 text-center text-midnight-muted">Loading results...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Score Summary Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-accent-purple/25 via-midnight-card to-midnight-card border border-accent-purple/40 p-6 sm:p-8 space-y-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-accent-cyan">
              Quiz Results
            </span>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-1">
              {result.quiz_title}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-2 rounded-2xl bg-accent-purple/20 border border-accent-purple/40 text-accent-purple font-bold text-sm flex items-center gap-1.5">
              <Zap className="w-4 h-4" /> +{result.xp_earned} XP
            </div>
            <Link
              to={`/quiz/${result.quiz_id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white text-slate-950 font-semibold text-xs hover:bg-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retake
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <div className="p-3.5 rounded-2xl bg-midnight-bg/70 border border-midnight-border">
            <p className="text-[11px] text-midnight-muted">Score</p>
            <p className="font-display font-bold text-xl">
              {result.score} / {result.max_score}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-midnight-bg/70 border border-midnight-border">
            <p className="text-[11px] text-midnight-muted">Accuracy</p>
            <p className="font-display font-bold text-xl text-accent-cyan">{result.accuracy}%</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-midnight-bg/70 border border-midnight-border">
            <p className="text-[11px] text-midnight-muted">Correct</p>
            <p className="font-display font-bold text-xl text-emerald-400">{result.correct_count}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-midnight-bg/70 border border-midnight-border">
            <p className="text-[11px] text-midnight-muted">Incorrect</p>
            <p className="font-display font-bold text-xl text-rose-400">{result.incorrect_count}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-midnight-bg/70 border border-midnight-border col-span-2 sm:col-span-1">
            <p className="text-[11px] text-midnight-muted">Time</p>
            <p className="font-display font-bold text-xl">{result.time_taken_seconds}s</p>
          </div>
        </div>

        {result.unlocked_achievements && result.unlocked_achievements.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex flex-wrap items-center gap-3 text-xs text-emerald-300">
            <Award className="w-5 h-5" />
            <span className="font-semibold">New Badge Unlocked:</span>
            {result.unlocked_achievements.map((a: any) => (
              <span key={a.code} className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 font-bold">
                {a.title} (+{a.xp_reward} XP)
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Answer Review + AI Tutor */}
      <div className="space-y-3">
        <h2 className="font-display font-bold text-lg">Answer Review & AI Tutor</h2>
        {(result.review || []).map((item: any, idx: number) => (
          <div
            key={item.question_id}
            className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {item.is_correct ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400" />
                )}
                <span className="text-xs font-semibold text-midnight-muted">
                  Question {idx + 1} · {item.topic_tag || item.question_type}
                </span>
              </div>
              <button
                onClick={() => {
                  setTutorContext({
                    questionId: item.question_id,
                    questionText: item.question_text,
                    explanation: item.explanation || '',
                  });
                  setTutorOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-purple/15 border border-accent-purple/40 text-accent-purple text-xs font-semibold hover:bg-accent-purple/25 transition"
              >
                <Bot className="w-3.5 h-3.5" /> Ask AI Tutor
              </button>
            </div>

            <p className="font-semibold text-sm sm:text-base">{item.question_text}</p>

            {item.options && item.options.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                {item.options.map((o: any) => (
                  <div
                    key={o.id}
                    className={`px-3 py-2 rounded-xl border ${
                      o.is_correct
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold'
                        : 'bg-midnight-bg border-midnight-border text-midnight-muted'
                    }`}
                  >
                    {o.option_text}
                    {o.match_pair_text ? ` → ${o.match_pair_text}` : ''}
                  </div>
                ))}
              </div>
            )}

            {item.explanation && (
              <div className="p-3 rounded-xl bg-midnight-bg/70 border border-midnight-border text-xs text-midnight-muted">
                <strong className="text-accent-cyan">Explanation:</strong> {item.explanation}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Rate Quiz */}
      {!rated && (
        <form
          onSubmit={submitRating}
          className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm">Rate This Quiz</h3>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setRating(n)}
                  className={n <= rating ? 'text-amber-400' : 'text-slate-600'}
                >
                  <Star className="w-5 h-5 fill-current" />
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Optional feedback for the creator..."
              className="flex-1 px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-accent-purple text-white text-xs font-semibold"
            >
              Submit Rating
            </button>
          </div>
        </form>
      )}

      <AITutorDrawer
        open={tutorOpen}
        onClose={() => setTutorOpen(false)}
        questionId={tutorContext.questionId}
        quizId={result.quiz_id}
        questionText={tutorContext.questionText}
        explanation={tutorContext.explanation}
      />
    </div>
  );
}
