import React, { useState } from 'react';
import { Bot, BookOpen, Lightbulb, Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  grounded?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  questionId?: number;
  quizId?: number;
  questionText: string;
  explanation?: string;
}

export function AITutorDrawer({
  open,
  onClose,
  questionId,
  quizId,
  questionText,
  explanation = '',
}: Props) {
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hi! I am your QuizFlow AI Tutor. Choose a depth level above or ask me for a simpler breakdown, concrete example, or revision tips.',
    },
  ]);

  if (!open) return null;

  const sendQuery = async (promptText: string, mode: 'explain' | 'example' | 'revision' = 'explain') => {
    if (!promptText.trim()) return;
    setMessages((prev) => [...prev, { role: 'user', content: promptText }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        reply: string;
        grounded_in_source: boolean;
      }>('/api/ai/tutor', {
        method: 'POST',
        body: JSON.stringify({
          question_id: questionId,
          quiz_id: quizId,
          question_text: questionText,
          explanation,
          user_message: promptText,
          level,
          mode,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.reply, grounded: res.grounded_in_source },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Tutor error: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-midnight-card border-l border-midnight-border shadow-2xl flex flex-col">
      <div className="p-4 border-b border-midnight-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-purple to-accent-cyan flex items-center justify-center text-white">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-sm">QuizFlow AI Tutor</h3>
            <p className="text-[11px] text-midnight-muted">Adaptive Explanations & Grounding</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-midnight-elevated text-midnight-muted"
          aria-label="Close AI Tutor"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Level Selector & Quick Chips */}
      <div className="p-3 border-b border-midnight-border space-y-2.5 bg-midnight-bg/40">
        <div className="flex items-center gap-1.5">
          {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setLevel(lvl)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                level === lvl
                  ? 'bg-accent-purple text-white shadow-glow'
                  : 'bg-midnight-card border border-midnight-border text-midnight-muted hover:text-midnight-text'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => sendQuery('Simplify this concept step by step', 'explain')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-midnight-card border border-midnight-border text-[11px] hover:border-accent-cyan"
          >
            <Sparkles className="w-3 h-3 text-accent-purple" /> Explain simply
          </button>
          <button
            onClick={() => sendQuery('Give me a concrete example', 'example')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-midnight-card border border-midnight-border text-[11px] hover:border-accent-cyan"
          >
            <Lightbulb className="w-3 h-3 text-accent-warning" /> Give example
          </button>
          <button
            onClick={() => sendQuery('What should I revise next?', 'revision')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-midnight-card border border-midnight-border text-[11px] hover:border-accent-cyan"
          >
            <BookOpen className="w-3 h-3 text-accent-cyan" /> Revision tips
          </button>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <div className="p-3 rounded-xl bg-midnight-bg/70 border border-midnight-border text-xs text-midnight-muted">
          <span className="font-semibold text-accent-cyan">Question Context:</span> {questionText}
        </div>
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-8 bg-accent-purple text-white'
                : 'mr-4 bg-midnight-elevated border border-midnight-border text-midnight-text'
            }`}
          >
            {m.grounded && (
              <span className="inline-block mb-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-semibold">
                Grounded in Uploaded Material
              </span>
            )}
            <div>{m.content}</div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-midnight-muted animate-pulse">AI Tutor is thinking...</div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuery(input, 'explain');
        }}
        className="p-3 border-t border-midnight-border flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a follow-up question..."
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm focus:border-accent-purple"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="p-2.5 rounded-xl bg-accent-purple text-white disabled:opacity-50"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
