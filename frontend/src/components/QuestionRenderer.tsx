import React from 'react';
import { Check, Code2, Image as ImageIcon } from 'lucide-react';

export interface QuestionOption {
  id: number;
  option_text: string;
  option_order?: number;
  match_pair_text?: string;
}

export interface QuizQuestionItem {
  id: number;
  question_text: string;
  question_type: string;
  difficulty: string;
  points: number;
  media_url?: string | null;
  code_snippet?: string | null;
  code_language?: string | null;
  topic_tag?: string | null;
  options: QuestionOption[];
  matching_targets?: string[];
}

interface Props {
  question: QuizQuestionItem;
  value: any;
  onChange: (val: any) => void;
  disabled?: boolean;
}

export function QuestionRenderer({ question, value, onChange, disabled }: Props) {
  const qtype = question.question_type;

  return (
    <div className="space-y-5">
      {/* Optional Image for image_based or any media */}
      {question.media_url && (
        <div className="rounded-2xl overflow-hidden border border-midnight-border bg-midnight-bg/70 p-3">
          <div className="flex items-center gap-2 text-xs text-midnight-muted mb-2">
            <ImageIcon className="w-3.5 h-3.5 text-accent-cyan" />
            <span>Reference Diagram / Media</span>
          </div>
          <img
            src={question.media_url}
            alt="Question visual reference"
            className="max-h-72 mx-auto rounded-xl object-contain"
          />
        </div>
      )}

      {/* Optional Code Snippet for code_based */}
      {question.code_snippet && (
        <div className="rounded-2xl overflow-hidden border border-accent-purple/30 bg-[#070B16]">
          <div className="px-4 py-2 bg-midnight-elevated/80 border-b border-midnight-border flex items-center justify-between text-xs text-midnight-muted">
            <span className="flex items-center gap-1.5 font-mono text-accent-cyan">
              <Code2 className="w-3.5 h-3.5" />
              {question.code_language || 'code'}
            </span>
          </div>
          <pre className="p-4 text-sm font-mono text-slate-100 overflow-x-auto leading-relaxed">
            <code>{question.code_snippet}</code>
          </pre>
        </div>
      )}

      {/* Question Text */}
      <h2 className="text-lg sm:text-xl font-display font-semibold leading-snug text-midnight-text">
        {question.question_text}
      </h2>

      {/* MCQ / True-False / Image-Based / Code-Based (Single Select) */}
      {['mcq', 'true_false', 'image_based', 'code_based'].includes(qtype) && (
        <div className="grid grid-cols-1 gap-3">
          {question.options.map((opt, idx) => {
            const selected = Number(value) === opt.id;
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange(opt.id)}
                className={`w-full text-left px-4 py-3.5 rounded-2xl border transition-all flex items-center gap-3.5 ${
                  selected
                    ? 'bg-accent-purple/15 border-accent-purple text-midnight-text shadow-glow'
                    : 'bg-midnight-bg/50 border-midnight-border hover:border-accent-purple/50 text-midnight-text'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                    selected
                      ? 'bg-accent-purple text-white'
                      : 'bg-midnight-elevated text-midnight-muted'
                  }`}
                >
                  {letters[idx] || idx + 1}
                </span>
                <span className="text-sm sm:text-base flex-1">{opt.option_text}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Multiple Select */}
      {qtype === 'multiple_select' && (
        <div className="space-y-3">
          <p className="text-xs font-medium text-accent-cyan">
            Select all applicable correct answers
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {question.options.map((opt) => {
              const selectedList: number[] = Array.isArray(value) ? value : [];
              const checked = selectedList.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (checked) {
                      onChange(selectedList.filter((id) => id !== opt.id));
                    } else {
                      onChange([...selectedList, opt.id]);
                    }
                  }}
                  className={`w-full text-left px-4 py-3.5 rounded-2xl border transition-all flex items-center gap-3.5 ${
                    checked
                      ? 'bg-accent-cyan/15 border-accent-cyan text-midnight-text'
                      : 'bg-midnight-bg/50 border-midnight-border hover:border-accent-cyan/50 text-midnight-text'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-accent-cyan border-accent-cyan text-slate-950'
                        : 'border-midnight-muted/50'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                  <span className="text-sm sm:text-base">{opt.option_text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fill in the Blanks */}
      {qtype === 'fill_blank' && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-midnight-muted">
            Enter the missing term or value
          </label>
          <input
            type="text"
            disabled={disabled}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type your exact answer..."
            className="w-full px-4 py-3.5 rounded-2xl bg-midnight-bg border border-midnight-border focus:border-accent-cyan text-midnight-text text-base"
          />
        </div>
      )}

      {/* Short Answer */}
      {qtype === 'short_answer' && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-midnight-muted">
            Write a concise answer
          </label>
          <textarea
            rows={3}
            disabled={disabled}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Enter your short answer response..."
            className="w-full px-4 py-3 rounded-2xl bg-midnight-bg border border-midnight-border focus:border-accent-cyan text-midnight-text text-sm"
          />
        </div>
      )}

      {/* Matching */}
      {qtype === 'matching' && (
        <div className="space-y-3">
          <p className="text-xs font-medium text-accent-cyan">
            Pair each concept on the left with its matching description on the right
          </p>
          {(question.options || []).map((opt) => {
            const currentMap: Record<string, string> =
              value && typeof value === 'object' && !Array.isArray(value) ? value : {};
            const targets = question.matching_targets || [];
            return (
              <div
                key={opt.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-midnight-bg/60 border border-midnight-border"
              >
                <span className="text-sm font-semibold text-midnight-text sm:w-2/5">
                  {opt.option_text}
                </span>
                <select
                  disabled={disabled}
                  value={currentMap[opt.option_text] || ''}
                  onChange={(e) =>
                    onChange({
                      ...currentMap,
                      [opt.option_text]: e.target.value,
                    })
                  }
                  className="sm:w-3/5 px-3 py-2.5 rounded-xl bg-midnight-card border border-midnight-border text-sm text-midnight-text"
                >
                  <option value="">Select matching pair...</option>
                  {targets.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
