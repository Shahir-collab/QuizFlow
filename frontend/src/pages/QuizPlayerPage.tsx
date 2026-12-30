import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { QuestionRenderer, QuizQuestionItem } from '../components/QuestionRenderer';

export function QuizPlayerPage() {
  const { quizId } = useParams();
  const { user, notify } = useApp();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [started, setStarted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, any>>({});
  const [bookmarked, setBookmarked] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const startTimeRef = useRef<number>(Date.now());
  const questionStartRef = useRef<number>(Date.now());
  const responseTimesRef = useRef<Record<number, number>>({});

  useEffect(() => {
    apiFetch<any>(`/api/attempts/play/${quizId}`)
      .then((data) => {
        setQuiz(data);
        setSecondsLeft((data.time_limit_minutes || 15) * 60);
        setBookmarked(new Set(data.bookmarked_question_ids || []));
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [quizId, notify]);

  useEffect(() => {
    if (!started || submitting) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [started, submitting]);

  const recordQuestionTime = (qId: number) => {
    const elapsed = (Date.now() - questionStartRef.current) / 1000;
    responseTimesRef.current[qId] = (responseTimesRef.current[qId] || 0) + elapsed;
    questionStartRef.current = Date.now();
  };

  const handleSubmit = async (autoExpired = false) => {
    if (!quiz || submitting) return;
    if (!user) {
      notify('Please sign in to submit and save your quiz results.', 'info');
      navigate('/auth?mode=login');
      return;
    }
    const currQ: QuizQuestionItem | undefined = quiz.questions[currentIndex];
    if (currQ) recordQuestionTime(currQ.id);

    setSubmitting(true);
    const totalElapsed = Math.round((Date.now() - startTimeRef.current) / 1000);
    try {
      const payload = {
        time_taken_seconds: totalElapsed,
        answers: quiz.questions.map((q: QuizQuestionItem) => ({
          question_id: q.id,
          answer: answers[q.id] ?? null,
          response_time_seconds: Math.round(responseTimesRef.current[q.id] || 12),
        })),
      };
      const result = await apiFetch<any>(`/api/attempts/submit/${quiz.id}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (autoExpired) {
        notify('Time expired — quiz submitted automatically!', 'info');
      } else {
        notify(`Quiz submitted! +${result.xp_earned} XP earned`, 'success');
      }
      navigate(`/results/${result.attempt_id}`, { state: { result } });
    } catch (err: any) {
      notify(err.message, 'error');
      setSubmitting(false);
    }
  };

  const toggleBookmark = async (questionId: number) => {
    if (!user) {
      notify('Sign in to bookmark questions.', 'info');
      return;
    }
    try {
      const res = await apiFetch<{ bookmarked: boolean }>('/api/attempts/bookmarks', {
        method: 'POST',
        body: JSON.stringify({ question_id: questionId }),
      });
      setBookmarked((prev) => {
        const next = new Set(prev);
        if (res.bookmarked) next.add(questionId);
        else next.delete(questionId);
        return next;
      });
      notify(res.bookmarked ? 'Question bookmarked for revision' : 'Bookmark removed', 'info');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-midnight-muted">Loading quiz session...</div>;
  }

  if (!quiz) {
    return <div className="p-10 text-center text-accent-error">Quiz not found.</div>;
  }

  const questions: QuizQuestionItem[] = quiz.questions || [];
  const currentQ = questions[currentIndex];

  if (!started) {
    return (
      <div className="max-w-2xl mx-auto rounded-3xl bg-midnight-card border border-midnight-border p-7 space-y-6 shadow-2xl">
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-accent-purple/15 text-accent-purple border border-accent-purple/30 capitalize">
            {quiz.category?.name || quiz.topic} · {quiz.difficulty}
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl pt-2">{quiz.title}</h1>
          <p className="text-sm text-midnight-muted">{quiz.description}</p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3.5 rounded-2xl bg-midnight-bg border border-midnight-border">
            <p className="text-xs text-midnight-muted">Questions</p>
            <p className="font-display font-bold text-xl">{questions.length}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-midnight-bg border border-midnight-border">
            <p className="text-xs text-midnight-muted">Time Limit</p>
            <p className="font-display font-bold text-xl">{quiz.time_limit_minutes}m</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-midnight-bg border border-midnight-border">
            <p className="text-xs text-midnight-muted">Pass Mark</p>
            <p className="font-display font-bold text-xl">{quiz.pass_percentage}%</p>
          </div>
        </div>

        {quiz.negative_marking && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            Negative marking is enabled (-{quiz.negative_mark_value} points per incorrect answer).
          </div>
        )}

        <button
          onClick={() => {
            startTimeRef.current = Date.now();
            questionStartRef.current = Date.now();
            setStarted(true);
          }}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white font-semibold text-sm shadow-glow flex items-center justify-center gap-2 hover:opacity-95"
        >
          <Play className="w-4 h-4 fill-current" /> Start Quiz Now
        </button>
      </div>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const answeredCount = questions.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
  }).length;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Status Bar */}
      <div className="p-4 rounded-2xl bg-midnight-card border border-midnight-border flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-midnight-muted">{quiz.title}</p>
          <p className="font-display font-bold text-sm">
            Question {currentIndex + 1} of {questions.length} · {answeredCount} answered
          </p>
        </div>
        <div
          className={`px-3.5 py-1.5 rounded-xl border text-sm font-mono font-bold flex items-center gap-2 ${
            secondsLeft < 60
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-400 animate-pulse'
              : 'bg-midnight-bg border-midnight-border text-accent-cyan'
          }`}
        >
          <Clock className="w-4 h-4" />
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </div>
      </div>

      {/* Question Navigator Pills */}
      <div className="flex flex-wrap gap-2">
        {questions.map((q, idx) => {
          const isAnswered =
            answers[q.id] !== undefined &&
            answers[q.id] !== null &&
            answers[q.id] !== '' &&
            !(Array.isArray(answers[q.id]) && answers[q.id].length === 0);
          const active = idx === currentIndex;
          return (
            <button
              key={q.id}
              onClick={() => {
                if (currentQ) recordQuestionTime(currentQ.id);
                setCurrentIndex(idx);
              }}
              className={`w-9 h-9 rounded-xl text-xs font-bold border transition ${
                active
                  ? 'bg-accent-purple text-white border-accent-purple shadow-glow'
                  : isAnswered
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-midnight-card border-midnight-border text-midnight-muted'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Active Question Card */}
      {currentQ && (
        <div className="p-6 rounded-3xl bg-midnight-card border border-midnight-border shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-accent-cyan/10 text-accent-cyan border border-accent-cyan/30">
              {currentQ.question_type.replace('_', ' ')} · {currentQ.points} pt
            </span>
            <button
              onClick={() => toggleBookmark(currentQ.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition ${
                bookmarked.has(currentQ.id)
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-midnight-bg border-midnight-border text-midnight-muted'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              {bookmarked.has(currentQ.id) ? 'Saved' : 'Bookmark'}
            </button>
          </div>

          <QuestionRenderer
            question={currentQ}
            value={answers[currentQ.id]}
            onChange={(val) => setAnswers((prev) => ({ ...prev, [currentQ.id]: val }))}
          />
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-2">
        <button
          disabled={currentIndex === 0}
          onClick={() => {
            if (currentQ) recordQuestionTime(currentQ.id);
            setCurrentIndex((i) => Math.max(0, i - 1));
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-midnight-card border border-midnight-border text-sm font-medium disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>

        {currentIndex < questions.length - 1 ? (
          <button
            onClick={() => {
              if (currentQ) recordQuestionTime(currentQ.id);
              setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
            }}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-accent-purple text-white text-sm font-semibold shadow-glow"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => handleSubmit(false)}
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-sm font-bold hover:bg-emerald-400 transition"
          >
            <Send className="w-4 h-4" /> {submitting ? 'Submitting...' : 'Submit Quiz'}
          </button>
        )}
      </div>
    </div>
  );
}
