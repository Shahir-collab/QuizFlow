import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  ImagePlus,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

const emptyQuestion = () => ({
  question_text: '',
  question_type: 'mcq',
  difficulty: 'intermediate',
  explanation: '',
  points: 1,
  media_url: '',
  code_snippet: '',
  code_language: 'python',
  topic_tag: '',
  metadata_json: { accepted_answers: [] as string[] },
  options: [
    { option_text: '', is_correct: true, match_pair_text: '' },
    { option_text: '', is_correct: false, match_pair_text: '' },
    { option_text: '', is_correct: false, match_pair_text: '' },
    { option_text: '', is_correct: false, match_pair_text: '' },
  ],
});

export function QuizBuilderPage() {
  const { notify } = useApp();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [topic, setTopic] = useState('Computer Science');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [visibility, setVisibility] = useState('public');
  const [timeLimit, setTimeLimit] = useState(15);
  const [randomizeQuestions, setRandomizeQuestions] = useState(false);
  const [randomizeOptions, setRandomizeOptions] = useState(false);
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [negativeValue, setNegativeValue] = useState(0.25);

  const [questions, setQuestions] = useState<any[]>([emptyQuestion()]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<any[]>('/api/quizzes/categories').then((cats) => {
      setCategories(cats);
      if (cats.length > 0) setCategoryId(String(cats[0].id));
    });
  }, []);

  const updateQ = (idx: number, patch: any) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const moveQ = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const uploadImage = async (idx: number, file: File) => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ media_url: string }>('/api/quizzes/media/upload', {
        method: 'POST',
        body: fd,
      });
      updateQ(idx, { media_url: res.media_url });
      notify('Image uploaded!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleSave = async (publish: boolean) => {
    if (!title.trim()) {
      notify('Please enter a quiz title.', 'error');
      return;
    }
    const prepared = questions.map((q) => {
      if (q.question_type === 'true_false' && q.options.length > 2) {
        return {
          ...q,
          options: [
            { option_text: 'True', is_correct: q.options[0]?.is_correct ?? true },
            { option_text: 'False', is_correct: !(q.options[0]?.is_correct ?? true) },
          ],
        };
      }
      if (['fill_blank', 'short_answer'].includes(q.question_type)) {
        return { ...q, options: [] };
      }
      return {
        ...q,
        options: q.options.filter((o: any) => o.option_text.trim() !== ''),
      };
    });

    setSaving(true);
    try {
      const created = await apiFetch<any>('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category_id: categoryId ? Number(categoryId) : null,
          topic,
          difficulty,
          visibility,
          is_published: publish,
          time_limit_minutes: timeLimit,
          randomize_questions: randomizeQuestions,
          randomize_options: randomizeOptions,
          negative_marking: negativeMarking,
          negative_mark_value: negativeValue,
          questions: prepared,
        }),
      });
      notify(publish ? 'Quiz published!' : 'Quiz saved as draft.', 'success');
      navigate(`/quiz/${created.id}`);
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
          <h1 className="font-display font-bold text-2xl sm:text-3xl">Custom Quiz Builder</h1>
          <p className="text-sm text-midnight-muted">
            Craft multi-format assessments with custom scoring, timers, and media
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-midnight-card border border-midnight-border text-xs font-semibold"
          >
            <Eye className="w-4 h-4 text-accent-cyan" /> Preview
          </button>
          <button
            onClick={() => handleSave(false)}
            disabled={saving}
            className="px-3.5 py-2 rounded-xl bg-midnight-card border border-midnight-border text-xs font-semibold"
          >
            Save Draft
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white text-xs font-semibold shadow-glow"
          >
            <Save className="w-4 h-4" /> Publish Quiz
          </button>
        </div>
      </div>

      {/* Quiz Settings Card */}
      <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border grid md:grid-cols-12 gap-4">
        <div className="md:col-span-6 space-y-3">
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Quiz Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Data Structures & Graph Algorithms"
              className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what learners will practice..."
              className="w-full px-3.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
            />
          </div>
        </div>

        <div className="md:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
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
              className="w-full px-2.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Visibility</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            >
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Topic Tag</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Time Limit (m)</label>
            <input
              type="number"
              min={1}
              max={180}
              value={timeLimit}
              onChange={(e) => setTimeLimit(Number(e.target.value))}
              className="w-full px-2.5 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            />
          </div>
          <div className="col-span-2 sm:col-span-3 flex flex-wrap gap-4 pt-1 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={randomizeQuestions}
                onChange={(e) => setRandomizeQuestions(e.target.checked)}
                className="accent-accent-purple"
              />
              Randomize Questions
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={randomizeOptions}
                onChange={(e) => setRandomizeOptions(e.target.checked)}
                className="accent-accent-purple"
              />
              Randomize Options
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={negativeMarking}
                onChange={(e) => setNegativeMarking(e.target.checked)}
                className="accent-accent-purple"
              />
              Negative Marking (-{negativeValue})
            </label>
          </div>
        </div>
      </div>

      {/* Question Cards */}
      <div className="space-y-4">
        {questions.map((q, idx) => (
          <div
            key={idx}
            className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display font-bold text-sm text-accent-cyan">
                Question {idx + 1}
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={q.question_type}
                  onChange={(e) => updateQ(idx, { question_type: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg bg-midnight-bg border border-midnight-border text-xs"
                >
                  <option value="mcq">Multiple Choice (MCQ)</option>
                  <option value="multiple_select">Multiple Select</option>
                  <option value="true_false">True or False</option>
                  <option value="fill_blank">Fill in the Blanks</option>
                  <option value="matching">Matching Pairs</option>
                  <option value="short_answer">Short Answer</option>
                  <option value="image_based">Image-Based</option>
                  <option value="code_based">Code-Based</option>
                </select>
                <button
                  onClick={() => moveQ(idx, -1)}
                  className="p-1.5 rounded-lg bg-midnight-bg border border-midnight-border"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => moveQ(idx, 1)}
                  className="p-1.5 rounded-lg bg-midnight-bg border border-midnight-border"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                {questions.length > 1 && (
                  <button
                    onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg bg-midnight-bg border border-midnight-border text-rose-400"
                    title="Delete question"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={2}
              value={q.question_text}
              onChange={(e) => updateQ(idx, { question_text: e.target.value })}
              placeholder="Enter question prompt..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
            />

            {q.question_type === 'image_based' && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs cursor-pointer hover:border-accent-cyan">
                  <ImagePlus className="w-4 h-4 text-accent-cyan" /> Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadImage(idx, f);
                    }}
                  />
                </label>
                <input
                  type="text"
                  value={q.media_url || ''}
                  onChange={(e) => updateQ(idx, { media_url: e.target.value })}
                  placeholder="Or paste image URL..."
                  className="flex-1 px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
                />
              </div>
            )}

            {q.question_type === 'code_based' && (
              <textarea
                rows={4}
                value={q.code_snippet || ''}
                onChange={(e) => updateQ(idx, { code_snippet: e.target.value })}
                placeholder="Paste code snippet..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B16] border border-midnight-border font-mono text-xs text-cyan-200"
              />
            )}

            {/* Answer Editor */}
            {['fill_blank', 'short_answer'].includes(q.question_type) ? (
              <div>
                <label className="block text-xs text-midnight-muted mb-1">
                  Accepted Answers (comma-separated)
                </label>
                <input
                  type="text"
                  value={(q.metadata_json?.accepted_answers || []).join(', ')}
                  onChange={(e) =>
                    updateQ(idx, {
                      metadata_json: {
                        accepted_answers: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  placeholder="e.g., O(1), constant"
                  className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
                />
              </div>
            ) : q.question_type === 'true_false' ? (
              <div className="flex gap-3 text-xs">
                {['True', 'False'].map((tf, ti) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() =>
                      updateQ(idx, {
                        options: [
                          { option_text: 'True', is_correct: ti === 0 },
                          { option_text: 'False', is_correct: ti === 1 },
                        ],
                      })
                    }
                    className={`px-4 py-2 rounded-xl border font-semibold ${
                      q.options[ti]?.is_correct
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-midnight-bg border-midnight-border text-midnight-muted'
                    }`}
                  >
                    {tf} {q.options[ti]?.is_correct && '✓'}
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {q.options.map((opt: any, oi: number) => (
                  <div
                    key={oi}
                    className="flex items-center gap-2 p-2 rounded-xl bg-midnight-bg border border-midnight-border"
                  >
                    <input
                      type={q.question_type === 'multiple_select' ? 'checkbox' : 'radio'}
                      name={`correct-${idx}`}
                      checked={opt.is_correct}
                      onChange={() => {
                        const nextOpts = q.options.map((o: any, oidx: number) => {
                          if (q.question_type === 'multiple_select') {
                            return oidx === oi ? { ...o, is_correct: !o.is_correct } : o;
                          }
                          return { ...o, is_correct: oidx === oi };
                        });
                        updateQ(idx, { options: nextOpts });
                      }}
                      className="accent-emerald-500"
                    />
                    <input
                      type="text"
                      value={opt.option_text}
                      onChange={(e) => {
                        const nextOpts = q.options.map((o: any, oidx: number) =>
                          oidx === oi ? { ...o, option_text: e.target.value } : o
                        );
                        updateQ(idx, { options: nextOpts });
                      }}
                      placeholder={`Option ${oi + 1}`}
                      className="flex-1 bg-transparent text-xs outline-none"
                    />
                    {q.question_type === 'matching' && (
                      <input
                        type="text"
                        value={opt.match_pair_text || ''}
                        onChange={(e) => {
                          const nextOpts = q.options.map((o: any, oidx: number) =>
                            oidx === oi ? { ...o, match_pair_text: e.target.value, is_correct: true } : o
                          );
                          updateQ(idx, { options: nextOpts });
                        }}
                        placeholder="Match target"
                        className="w-32 px-2 py-1 rounded bg-midnight-card text-[11px] border border-midnight-border"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={q.explanation}
              onChange={(e) => updateQ(idx, { explanation: e.target.value })}
              placeholder="Explanation shown after submission..."
              className="w-full px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-xs"
            />
          </div>
        ))}

        <button
          type="button"
          onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
          className="w-full py-3.5 rounded-2xl border-2 border-dashed border-midnight-border hover:border-accent-purple text-sm font-semibold flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4 h-4 text-accent-purple" /> Add Another Question
        </button>
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-midnight-card border border-midnight-border p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-midnight-border pb-3">
              <div>
                <h3 className="font-display font-bold text-lg">{title || 'Untitled Quiz Preview'}</h3>
                <p className="text-xs text-midnight-muted">
                  {questions.length} questions · {timeLimit}m · {difficulty}
                </p>
              </div>
              <button
                onClick={() => setPreviewOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-midnight-bg border border-midnight-border text-xs"
              >
                Close
              </button>
            </div>
            {questions.map((q, i) => (
              <div key={i} className="p-4 rounded-xl bg-midnight-bg border border-midnight-border space-y-2">
                <p className="text-xs text-accent-cyan uppercase">{q.question_type}</p>
                <p className="text-sm font-semibold">{q.question_text || '(No question text)'}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
