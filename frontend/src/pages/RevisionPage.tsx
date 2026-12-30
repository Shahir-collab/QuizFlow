import React, { useEffect, useState } from 'react';
import { Bookmark, Bot, CheckCircle2, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { AITutorDrawer } from '../components/AITutorDrawer';

export function RevisionPage() {
  const { notify } = useApp();
  const [pool, setPool] = useState<{ mistakes: any[]; bookmarks: any[] }>({
    mistakes: [],
    bookmarks: [],
  });
  const [tab, setTab] = useState<'mistakes' | 'bookmarks'>('mistakes');
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [practiceMode, setPracticeMode] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorCtx, setTutorCtx] = useState({ questionId: 0, questionText: '', explanation: '' });

  const loadPool = () => {
    apiFetch<{ mistakes: any[]; bookmarks: any[] }>('/api/attempts/revision-pool')
      .then(setPool)
      .catch((err) => notify(err.message, 'error'));
  };

  useEffect(() => {
    loadPool();
  }, []);

  const removeBookmark = async (qid: number) => {
    await apiFetch('/api/attempts/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ question_id: qid }),
    });
    notify('Bookmark removed', 'info');
    loadPool();
  };

  const activeList = tab === 'mistakes' ? pool.mistakes : pool.bookmarks;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl flex items-center gap-2.5">
            <Sparkles className="w-7 h-7 text-accent-cyan" /> Saved Questions & Revision Mode
          </h1>
          <p className="text-sm text-midnight-muted">
            Practice bookmarked cards and turn past mistakes into permanent mastery
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setTab('mistakes');
              setPracticeMode(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              tab === 'mistakes'
                ? 'bg-accent-purple text-white border-accent-purple'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            Mistakes ({pool.mistakes.length})
          </button>
          <button
            onClick={() => {
              setTab('bookmarks');
              setPracticeMode(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              tab === 'bookmarks'
                ? 'bg-accent-purple text-white border-accent-purple'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            Bookmarks ({pool.bookmarks.length})
          </button>
          {activeList.length > 0 && (
            <button
              onClick={() => {
                setPracticeIdx(0);
                setRevealed(false);
                setPracticeMode((v) => !v);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
            >
              {practiceMode ? 'Exit Revision Mode' : 'Start Revision Drill'}
            </button>
          )}
        </div>
      </div>

      {activeList.length === 0 ? (
        <div className="p-12 rounded-2xl bg-midnight-card border border-midnight-border text-center text-sm text-midnight-muted">
          {tab === 'mistakes'
            ? 'No missed questions yet — keep challenging yourself!'
            : 'No bookmarked questions yet. Tap the Bookmark icon during any quiz.'}
        </div>
      ) : practiceMode ? (
        <div className="max-w-2xl mx-auto p-6 rounded-3xl bg-midnight-card border border-accent-purple/40 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between text-xs text-midnight-muted">
            <span>
              Card {practiceIdx + 1} of {activeList.length}
            </span>
            <span>{activeList[practiceIdx].quiz_title}</span>
          </div>
          <h2 className="font-display font-bold text-xl">{activeList[practiceIdx].question_text}</h2>

          {revealed ? (
            <div className="space-y-3">
              {activeList[practiceIdx].options?.map((o: any) => (
                <div
                  key={o.id}
                  className={`p-3 rounded-xl border text-sm flex items-center gap-2 ${
                    o.is_correct
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold'
                      : 'bg-midnight-bg border-midnight-border text-midnight-muted'
                  }`}
                >
                  {o.is_correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  {o.option_text}
                </div>
              ))}
              {activeList[practiceIdx].explanation && (
                <p className="p-3 rounded-xl bg-midnight-bg text-xs text-accent-cyan">
                  {activeList[practiceIdx].explanation}
                </p>
              )}
            </div>
          ) : (
            <button
              onClick={() => setRevealed(true)}
              className="w-full py-3 rounded-xl bg-accent-purple text-white font-semibold text-sm"
            >
              Reveal Answer & Explanation
            </button>
          )}

          <div className="flex justify-between pt-2">
            <button
              disabled={practiceIdx === 0}
              onClick={() => {
                setPracticeIdx((i) => i - 1);
                setRevealed(false);
              }}
              className="px-4 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => {
                if (practiceIdx + 1 < activeList.length) {
                  setPracticeIdx((i) => i + 1);
                  setRevealed(false);
                } else {
                  setPracticeMode(false);
                  notify('Revision drill completed!', 'success');
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {practiceIdx + 1 < activeList.length ? 'Next Card' : 'Finish Drill'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {activeList.map((q) => (
            <div
              key={q.id}
              className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-accent-cyan">
                  {q.quiz_title} · {q.topic_tag || q.question_type}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setTutorCtx({
                        questionId: q.id,
                        questionText: q.question_text,
                        explanation: q.explanation || '',
                      });
                      setTutorOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent-purple/15 text-accent-purple text-xs font-semibold"
                  >
                    <Bot className="w-3.5 h-3.5" /> AI Tutor
                  </button>
                  {tab === 'bookmarks' && (
                    <button
                      onClick={() => removeBookmark(q.id)}
                      className="p-1.5 rounded-lg bg-midnight-bg border border-midnight-border text-amber-400"
                      title="Remove bookmark"
                    >
                      <Bookmark className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}
                </div>
              </div>
              <p className="font-semibold text-sm sm:text-base">{q.question_text}</p>
              {q.explanation && (
                <p className="text-xs text-midnight-muted">Answer Key Note: {q.explanation}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <AITutorDrawer
        open={tutorOpen}
        onClose={() => setTutorOpen(false)}
        questionId={tutorCtx.questionId}
        questionText={tutorCtx.questionText}
        explanation={tutorCtx.explanation}
      />
    </div>
  );
}
