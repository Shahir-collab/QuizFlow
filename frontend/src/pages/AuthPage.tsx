import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'learner' | 'educator'>('learner');
  const [resetToken, setResetToken] = useState('');
  const [issuedDemoToken, setIssuedDemoToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { loginWithToken, notify } = useApp();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ access_token: string; user: any }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        loginWithToken(res.access_token, res.user);
        notify(`Welcome back, ${res.user.name}!`, 'success');
        navigate('/dashboard');
      } else if (mode === 'register') {
        const res = await apiFetch<{ access_token: string; user: any }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, role }),
        });
        loginWithToken(res.access_token, res.user);
        notify('Account created! Welcome to QuizFlow.', 'success');
        navigate('/dashboard');
      } else {
        if (!resetToken) {
          const res = await apiFetch<{ message: string; demo_token?: string }>(
            '/api/auth/password-reset/request',
            {
              method: 'POST',
              body: JSON.stringify({ email }),
            }
          );
          if (res.demo_token) setIssuedDemoToken(res.demo_token);
          notify(res.message, 'info');
        } else {
          const res = await apiFetch<{ message: string }>('/api/auth/password-reset/confirm', {
            method: 'POST',
            body: JSON.stringify({ token: resetToken, new_password: password }),
          });
          notify(res.message, 'success');
          setMode('login');
          setResetToken('');
          setIssuedDemoToken(null);
        }
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleDemo = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ access_token: string; user: any }>('/api/auth/social', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'google',
          email: 'scholar.google@quizflow.ai',
          name: 'Google Scholar User',
        }),
      });
      loginWithToken(res.access_token, res.user);
      notify('Signed in via Google OAuth', 'success');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1020] text-[#E2E8F0] bg-grid-pattern flex items-center justify-center p-5">
      <div className="w-full max-w-md space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to QuizFlow Home
        </Link>

        <div className="rounded-3xl bg-[#151D32] border border-slate-800 p-7 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] flex items-center justify-center text-white font-display font-bold shadow-glow">
              Q
            </div>
            <div>
              <h1 className="font-display font-bold text-xl">
                {mode === 'login'
                  ? 'Sign In to QuizFlow'
                  : mode === 'register'
                  ? 'Create Your Account'
                  : 'Password Recovery'}
              </h1>
              <p className="text-xs text-slate-400">
                AI-powered quizzes, adaptive learning & multiplayer
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {issuedDemoToken && (
            <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 text-xs space-y-1">
              <p className="font-semibold">Verification Code Issued:</p>
              <code className="block font-mono text-white bg-[#0B1020] px-2 py-1 rounded">
                {issuedDemoToken}
              </code>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['learner', 'educator'] as const).map((r) => (
                      <button
                        type="button"
                        key={r}
                        onClick={() => setRole(r)}
                        className={`py-2 rounded-xl border text-xs font-semibold capitalize ${
                          role === r
                            ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-white'
                            : 'bg-[#0B1020] border-slate-700 text-slate-400'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {mode === 'login' ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Email or Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="alex@quizflow.ai"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 text-sm"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 text-sm"
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && issuedDemoToken && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Verification Token
                </label>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste verification code"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 text-sm"
                />
              </div>
            )}

            {(mode !== 'reset' || issuedDemoToken) && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-indigo-600 text-white font-semibold text-sm shadow-glow hover:opacity-95 transition disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : issuedDemoToken
                ? 'Confirm New Password'
                : 'Send Verification Code'}
            </button>
          </form>

          {mode !== 'reset' && (
            <>
              <div className="relative flex items-center justify-center">
                <span className="h-px bg-slate-800 w-full" />
                <span className="px-3 text-[11px] text-slate-500 bg-[#151D32] uppercase">or</span>
                <span className="h-px bg-slate-800 w-full" />
              </div>
              <button
                type="button"
                onClick={handleGoogleDemo}
                className="w-full py-2.5 rounded-xl bg-[#0B1020] border border-slate-700 hover:border-slate-500 text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4 text-[#22D3EE]" /> Continue with Google
              </button>
            </>
          )}

          <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
            {mode === 'login' ? (
              <>
                <button onClick={() => setMode('register')} className="hover:text-white">
                  Create an account
                </button>
                <button onClick={() => setMode('reset')} className="hover:text-[#22D3EE]">
                  Forgot password?
                </button>
              </>
            ) : (
              <button onClick={() => setMode('login')} className="hover:text-white">
                Already have an account? Sign in
              </button>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#0B1020]/70 border border-slate-800 text-[11px] text-slate-400 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Demo Credentials
            </div>
            <p>Learner: <code>alex@quizflow.ai</code> / <code>learner123</code></p>
            <p>Educator: <code>educator@quizflow.ai</code> / <code>educator123</code></p>
            <p>Admin: <code>admin@quizflow.ai</code> / <code>admin123</code></p>
          </div>
        </div>
      </div>
    </div>
  );
}
