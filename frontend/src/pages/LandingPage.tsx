import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Brain,
  CheckCircle2,
  FileText,
  Gamepad2,
  Layers,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function LandingPage() {
  const { user, loginWithToken, notify } = useApp();
  const navigate = useNavigate();
  const [demoTopic, setDemoTopic] = useState('Machine Learning & Transformers');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoQuestions, setDemoQuestions] = useState<any[]>([]);

  const runDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await apiFetch<{ questions: any[] }>(
        `/api/ai/demo-preview?topic=${encodeURIComponent(demoTopic)}`
      );
      setDemoQuestions(res.questions || []);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const quickDemoLogin = async (identifier: string, password: string) => {
    try {
      const res = await apiFetch<{ access_token: string; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      loginWithToken(res.access_token, res.user);
      notify(`Signed in as ${res.user.name}`, 'success');
      navigate('/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const features = [
    {
      icon: Sparkles,
      title: 'AI Quiz Generation',
      desc: 'Generate validated quizzes from any topic or uploaded PDF, DOCX, and TXT study notes.',
      color: 'text-accent-purple',
    },
    {
      icon: Brain,
      title: 'Adaptive Difficulty',
      desc: 'Detects weak topics, calibrates difficulty, and builds personalized Smart Revision queues.',
      color: 'text-accent-cyan',
    },
    {
      icon: Bot,
      title: 'Grounded AI Tutor',
      desc: 'Ask follow-up questions at Beginner, Intermediate, or Advanced depth grounded in your docs.',
      color: 'text-emerald-400',
    },
    {
      icon: Gamepad2,
      title: 'Live Multiplayer Arena',
      desc: 'Host real-time quiz rooms with QR code join, speed bonuses, and live leaderboards.',
      color: 'text-amber-400',
    },
    {
      icon: BarChart3,
      title: 'Deep Analytics',
      desc: 'Track score trends, subject mastery, response speed, and exportable progress reports.',
      color: 'text-pink-400',
    },
    {
      icon: Trophy,
      title: 'Gamification & Badges',
      desc: 'Earn XP, level up, unlock hexagonal achievement badges, and maintain daily streaks.',
      color: 'text-indigo-400',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B1020] text-[#E2E8F0] bg-grid-pattern">
      {/* Header */}
      <header className="max-w-7xl mx-auto px-5 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] flex items-center justify-center shadow-glow font-display font-bold text-white text-lg">
            Q
          </div>
          <span className="font-display font-extrabold text-xl tracking-tight">
            Quiz<span className="text-[#22D3EE]">Flow</span>
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-7 text-sm text-slate-300">
          <a href="#features" className="hover:text-white transition">Features</a>
          <a href="#demo" className="hover:text-white transition">AI Demo</a>
          <a href="#how-it-works" className="hover:text-white transition">How It Works</a>
          <Link to="/explore" className="hover:text-white transition">Public Quizzes</Link>
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <Link
              to="/dashboard"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-indigo-600 text-white text-sm font-semibold shadow-glow"
            >
              Open Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className="px-4 py-2 rounded-xl border border-slate-700 text-sm font-medium hover:bg-slate-800 transition"
              >
                Sign In
              </Link>
              <Link
                to="/auth?mode=register"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-indigo-600 text-white text-sm font-semibold shadow-glow hover:opacity-95 transition"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-5 pt-12 pb-16 grid lg:grid-cols-12 gap-10 items-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-7 space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/40 text-xs font-semibold text-purple-300">
            <Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>AI-Powered Adaptive Learning Ecosystem</span>
          </div>
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-tight tracking-tight">
            Master Any Subject with{' '}
            <span className="bg-gradient-to-r from-[#8B5CF6] via-[#22D3EE] to-emerald-400 bg-clip-text text-transparent">
              Intelligent Quizzes
            </span>
          </h1>
          <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
            Transform PDFs, lecture notes, or any topic into interactive multi-format assessments.
            Detect knowledge gaps automatically, practice with an adaptive AI Tutor, and compete live
            in multiplayer quiz arenas.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to={user ? '/ai-generator' : '/auth?mode=register'}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-indigo-600 text-white font-semibold shadow-glow hover:scale-[1.01] transition"
            >
              <span>Launch AI Quiz Studio</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#151D32] border border-slate-700/80 text-slate-200 font-semibold hover:border-[#22D3EE]/60 transition"
            >
              <span>Explore Public Quizzes</span>
            </Link>
          </div>

          {/* Instant Demo Role Buttons */}
          <div className="pt-4 border-t border-slate-800/80">
            <p className="text-xs text-slate-400 mb-2.5 font-medium">
              Instant 1-Click Demo Access:
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => quickDemoLogin('alex@quizflow.ai', 'learner123')}
                className="px-3.5 py-2 rounded-xl bg-[#151D32] border border-slate-700 hover:border-[#22D3EE] text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <span>🦊</span> Learner Demo (Alex)
              </button>
              <button
                onClick={() => quickDemoLogin('educator@quizflow.ai', 'educator123')}
                className="px-3.5 py-2 rounded-xl bg-[#151D32] border border-slate-700 hover:border-[#8B5CF6] text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <span>🦉</span> Educator Demo
              </button>
              <button
                onClick={() => quickDemoLogin('admin@quizflow.ai', 'admin123')}
                className="px-3.5 py-2 rounded-xl bg-[#151D32] border border-slate-700 hover:border-emerald-400 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Admin Demo
              </button>
            </div>
          </div>
        </motion.div>

        {/* Interactive AI Demo Card */}
        <motion.div
          id="demo"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="lg:col-span-5 rounded-3xl bg-[#151D32]/90 border border-slate-700/60 p-6 shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
              Live AI Quiz Preview
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              8 Question Formats
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={demoTopic}
              onChange={(e) => setDemoTopic(e.target.value)}
              placeholder="Enter any topic..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 text-sm text-white"
            />
            <button
              onClick={runDemo}
              disabled={demoLoading}
              className="px-4 py-2.5 rounded-xl bg-[#8B5CF6] text-white text-sm font-semibold hover:bg-purple-500 transition disabled:opacity-60"
            >
              {demoLoading ? 'Generating...' : 'Try AI'}
            </button>
          </div>

          <div className="space-y-2.5 min-h-[220px]">
            {demoQuestions.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#0B1020]/70 border border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-xs text-purple-300 font-semibold">
                  <Zap className="w-4 h-4 text-[#22D3EE]" /> Sample Output Preview
                </div>
                <p className="text-sm text-slate-200 font-medium">
                  "What is the time complexity of standard scaled dot-product self-attention with respect to sequence length n?"
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-[#151D32] border border-slate-700 text-slate-400">A. O(n)</div>
                  <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-semibold">B. O(n²) ✓</div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Click <strong className="text-white">Try AI</strong> above to synthesize live questions on any topic.
                </p>
              </div>
            ) : (
              demoQuestions.map((q, i) => (
                <div key={i} className="p-3 rounded-xl bg-[#0B1020]/80 border border-slate-700/70 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#22D3EE]">
                    <span>Q{i + 1} · {q.question_type}</span>
                    <span>{q.difficulty}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-100">{q.question_text}</p>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-5 py-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="font-display font-bold text-3xl">Everything Needed for Deep Mastery</h2>
          <p className="text-slate-400 text-sm mt-2">
            Built around Midnight Academia ergonomics, adaptive analytics, and real-time competition.
          </p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="p-6 rounded-2xl bg-[#151D32]/85 border border-slate-800 hover:border-[#8B5CF6]/50 transition space-y-3"
              >
                <div className={`w-11 h-11 rounded-xl bg-[#0B1020] border border-slate-800 flex items-center justify-center ${f.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg">{f.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-5 py-14 border-t border-slate-800/80">
        <h2 className="font-display font-bold text-2xl sm:text-3xl text-center mb-8">
          How QuizFlow Works
        </h2>
        <div className="grid md:grid-cols-4 gap-4">
          {[
            { icon: FileText, step: '01', title: 'Upload or Prompt', text: 'Enter a topic or drop a PDF/DOCX/TXT study guide.' },
            { icon: Layers, step: '02', title: 'Review & Customize', text: 'Edit AI-validated questions or add 8 interactive formats.' },
            { icon: CheckCircle2, step: '03', title: 'Play & Learn', text: 'Take timed quizzes or battle live in multiplayer rooms.' },
            { icon: Brain, step: '04', title: 'Adapt & Level Up', text: 'Use AI Tutor explanations, Revision Mode & Analytics.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="p-5 rounded-2xl bg-[#151D32] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <Icon className="w-5 h-5 text-[#22D3EE]" />
                  <span className="text-xs font-mono text-slate-500">{item.step}</span>
                </div>
                <h3 className="font-display font-bold text-base">{item.title}</h3>
                <p className="text-xs text-slate-400">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="max-w-7xl mx-auto px-5 py-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
        <span>QuizFlow v1.0 · AI-Powered Interactive Quiz & Adaptive Learning Platform</span>
        <div className="flex gap-5">
          <Link to="/explore" className="hover:text-slate-300">Explore Quizzes</Link>
          <Link to="/auth?mode=login" className="hover:text-slate-300">Sign In</Link>
          <Link to="/auth?mode=register" className="hover:text-slate-300">Create Account</Link>
        </div>
      </footer>
    </div>
  );
}
