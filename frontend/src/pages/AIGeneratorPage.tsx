import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  FileUp,
  History,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function AIGeneratorPage() {
  const { notify } = useApp();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);

  const [topic, setTopic] = useState('Retrieval-Augmented Generation & Vector Search');
  const [categoryId, setCategoryId] = useState<string>('');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [questionCount, setQuestionCount] = useState(5);
  const [language, setLanguage] = useState('English');
  const [timeLimit, setTimeLimit] = useState(12);
  const [includeExplanations, setIncludeExplanations] = useState(true);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([
    'mcq',
    'true_false',
    'multiple_select',
    'fill_blank',
  ]);

  const [uploadedDoc, setUploadedDoc] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [generatedQuestions, setGeneratedQuestions] = useState<any[]>([]);
  const [providerUsed, setProviderUsed] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [quizTitle, setQuizTitle] = useState('');

  useEffect(() => {
    apiFetch<any[]>('/api/quizzes/categories').then((cats) => {
      setCategories(cats);
      if (cats.length > 0) setCategoryId(String(cats[0].id));
    });
    apiFetch<any[]>('/api/ai/history').then(setHistory).catch(() => {});
  }, []);

  const toggleType = (t: string) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t]
    );
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch('/api/ai/upload-document', {
        method: 'POST',
        body: fd,
      });
      setUploadedDoc(res);
      if (!topic || topic.startsWith('Retrieval')) {
        setTopic(file.name.replace(/\.[^/.]+$/, ''));
      }
      notify(`Extracted text from ${res.file_name} (${res.char_count} chars)`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerate = async () => {
    if (!topic.trim()) {
      notify('Please enter a topic first.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiFetch<any>('/api/ai/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          difficulty,
          question_count: questionCount,
          question_types: selectedTypes,
          language,
          time_limit_minutes: timeLimit,
          include_explanations: includeExplanations,
          document_id: uploadedDoc?.document_id || null,
        }),
      });
      setGeneratedQuestions(res.questions || []);
      setProviderUsed(res.provider_used);
      setWarnings(res.validation_warnings || []);
      setQuizTitle(`${topic} (${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)})`);
      apiFetch<any[]>('/api/ai/history').then(setHistory).catch(() => {});
      notify(`Generated ${res.questions.length} validated questions!`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const regenerateOne = async (idx: number) => {
    const target = generatedQuestions[idx];
    try {
      const res = await apiFetch<any>('/api/ai/regenerate-question', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          difficulty,
          question_type: target.question_type,
          document_id: uploadedDoc?.document_id || null,
        }),
      });
      setGeneratedQuestions((prev) => prev.map((q, i) => (i === idx ? res.question : q)));
      notify('Question regenerated!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const saveAndPlay = async (playImmediately: boolean) => {
    if (generatedQuestions.length === 0) return;
    setSaving(true);
    try {
      const created = await apiFetch<any>('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          title: quizTitle || topic,
          description: uploadedDoc
            ? `AI-generated from uploaded document: ${uploadedDoc.file_name}`
            : `AI-generated ${difficulty} quiz on ${topic}`,
          category_id: categoryId ? Number(categoryId) : null,
          topic,
          difficulty,
          visibility: 'public',
          is_published: true,
          is_ai_generated: true,
          source_document_id: uploadedDoc?.document_id || null,
          time_limit_minutes: timeLimit,
          questions: generatedQuestions,
        }),
      });
      notify('AI Quiz saved to your library!', 'success');
      if (playImmediately) {
        navigate(`/quiz/${created.id}`);
      } else {
        navigate('/explore');
      }
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl flex items-center gap-2.5">
            <BookOpen className="w-7 h-7 text-accent-purple" />
            AI Quiz Studio
          </h1>
          <p className="text-sm text-midnight-muted">
            Synthesize validated quizzes from topics or PDF, DOCX, and TXT study documents
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-4">
            <h2 className="font-display font-bold text-base">1. Source & Topic</h2>
            <div>
              <label className="block text-xs font-medium text-midnight-muted mb-1">
                Topic or Learning Objective
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Machine Learning, Constitutional Law, Organic Chemistry"
                className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
              />
            </div>

            {/* Document Upload */}
            <div>
              <label className="block text-xs font-medium text-midnight-muted mb-1.5">
                Optional Study Document (PDF, DOCX, TXT, MD)
              </label>
              <label className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed border-midnight-border hover:border-accent-cyan/70 bg-midnight-bg/50 cursor-pointer transition text-center">
                <FileUp className="w-7 h-7 text-accent-cyan mb-2" />
                <span className="text-xs font-semibold">
                  {uploading
                    ? 'Extracting document text...'
                    : uploadedDoc
                    ? `Loaded: ${uploadedDoc.file_name} (${uploadedDoc.char_count} chars)`
                    : 'Click to upload PDF, DOCX, or TXT'}
                </span>
                <span className="text-[11px] text-midnight-muted mt-0.5">
                  AI explanations will prioritize your uploaded material
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Subject</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Questions ({questionCount})</label>
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full accent-accent-purple"
                />
              </div>
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Time Limit (mins)</label>
                <input
                  type="number"
                  min={2}
                  max={120}
                  value={timeLimit}
                  onChange={(e) => setTimeLimit(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-midnight-muted mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
                >
                  <option>English</option>
                  <option>Spanish</option>
                  <option>French</option>
                  <option>German</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeExplanations}
                  onChange={(e) => setIncludeExplanations(e.target.checked)}
                  className="accent-accent-purple"
                />
                Include AI Explanations
              </label>
            </div>

            <div>
              <label className="block text-xs text-midnight-muted mb-1.5">Question Formats</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['mcq', 'MCQ'],
                  ['multiple_select', 'Multi-Select'],
                  ['true_false', 'True/False'],
                  ['fill_blank', 'Fill Blank'],
                  ['short_answer', 'Short Answer'],
                  ['matching', 'Matching'],
                  ['code_based', 'Code'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => toggleType(val)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      selectedTypes.includes(val)
                        ? 'bg-accent-purple/20 border-accent-purple text-white'
                        : 'bg-midnight-bg border-midnight-border text-midnight-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white font-semibold text-sm shadow-glow flex items-center justify-center gap-2 hover:opacity-95 transition disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Synthesizing & Validating...' : 'Generate Quiz with AI'}
            </button>
          </div>

          {/* Recent Generation History */}
          <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <History className="w-4 h-4 text-accent-cyan" /> Generation History
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {history.length === 0 ? (
                <p className="text-xs text-midnight-muted">No generations recorded yet.</p>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-xl bg-midnight-bg/60 border border-midnight-border flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{h.topic}</p>
                      <p className="text-[10px] text-midnight-muted">
                        {h.source_type} · {h.question_count} Qs · {h.model_provider}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-400">
                      {h.generation_status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Review & Edit Canvas */}
        <div className="lg:col-span-7 space-y-4">
          {generatedQuestions.length === 0 ? (
            <div className="h-full min-h-[420px] rounded-2xl bg-midnight-card border border-midnight-border p-8 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-accent-purple/15 border border-accent-purple/30 flex items-center justify-center text-accent-purple">
                <Upload className="w-6 h-6" />
              </div>
              <h3 className="font-display font-bold text-lg">Ready to Generate</h3>
              <p className="text-xs text-midnight-muted max-w-md">
                Configure your topic or upload a document on the left, then review, edit, or
                regenerate individual questions here before publishing.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-midnight-card border border-midnight-border p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-midnight-border">
                <div className="flex-1">
                  <input
                    type="text"
                    value={quizTitle}
                    onChange={(e) => setQuizTitle(e.target.value)}
                    className="w-full font-display font-bold text-lg bg-transparent border-b border-transparent focus:border-accent-purple outline-none"
                  />
                  <p className="text-xs text-midnight-muted flex items-center gap-2 mt-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Validated {generatedQuestions.length} questions · Engine: {providerUsed}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => saveAndPlay(false)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs font-semibold hover:border-accent-cyan"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Quiz
                  </button>
                  <button
                    onClick={() => saveAndPlay(true)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" /> Save & Play
                  </button>
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                  {warnings.join(' · ')}
                </div>
              )}

              <div className="space-y-4 max-h-[640px] overflow-y-auto pr-1">
                {generatedQuestions.map((q, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-midnight-bg/70 border border-midnight-border space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-cyan">
                        Q{idx + 1} · {q.question_type}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => regenerateOne(idx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-midnight-card border border-midnight-border text-[11px] hover:border-accent-purple"
                        >
                          <RefreshCw className="w-3 h-3" /> Regenerate
                        </button>
                        <button
                          onClick={() =>
                            setGeneratedQuestions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 rounded-lg bg-midnight-card border border-midnight-border text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={q.question_text}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGeneratedQuestions((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, question_text: val } : item))
                        );
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-midnight-card border border-midnight-border text-sm font-medium"
                    />

                    {q.options && q.options.length > 0 && (
                      <div className="grid sm:grid-cols-2 gap-2">
                        {q.options.map((o: any, oi: number) => (
                          <div
                            key={oi}
                            className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between ${
                              o.is_correct
                                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                                : 'bg-midnight-card border-midnight-border text-midnight-muted'
                            }`}
                          >
                            <span>{o.option_text}</span>
                            {o.match_pair_text && (
                              <span className="text-accent-cyan">→ {o.match_pair_text}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {q.explanation && (
                      <p className="text-xs text-midnight-muted italic">
                        Explanation: {q.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
