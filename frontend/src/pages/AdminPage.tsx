import React, { useEffect, useState } from 'react';
import {
  Check,
  Flag,
  FolderPlus,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';

export function AdminPage() {
  const { notify } = useApp();
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [settingsList, setSettingsList] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<'users' | 'quizzes' | 'reports' | 'categories' | 'config'>('users');

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#8B5CF6');

  const loadAll = async () => {
    try {
      const [ov, us, qz, rep, cats, sets, logs] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch<any[]>('/api/admin/users'),
        apiFetch<any[]>('/api/admin/quizzes'),
        apiFetch<any[]>('/api/admin/reports'),
        apiFetch<any[]>('/api/quizzes/categories'),
        apiFetch<any[]>('/api/admin/settings'),
        apiFetch<any[]>('/api/admin/audit-logs'),
      ]);
      setOverview(ov);
      setUsers(us);
      setQuizzes(qz);
      setReports(rep);
      setCategories(cats);
      setSettingsList(sets);
      setAuditLogs(logs);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUserStatus = async (u: any) => {
    const next = u.account_status === 'active' ? 'suspended' : 'active';
    await apiFetch(`/api/admin/users/${u.id}?account_status=${next}`, { method: 'PATCH' });
    notify(`User ${u.username} set to ${next}`, 'info');
    loadAll();
  };

  const changeUserRole = async (uid: number, role: string) => {
    await apiFetch(`/api/admin/users/${uid}?role=${role}`, { method: 'PATCH' });
    notify('User role updated', 'success');
    loadAll();
  };

  const moderateQuiz = async (qid: number, status: 'approved' | 'rejected') => {
    await apiFetch(`/api/admin/quizzes/${qid}/moderate?status=${status}`, { method: 'PATCH' });
    notify(`Quiz ${status}`, 'info');
    loadAll();
  };

  const resolveReport = async (rid: number, status: 'resolved' | 'dismissed') => {
    await apiFetch(`/api/admin/reports/${rid}?status=${status}`, { method: 'PATCH' });
    notify(`Report ${status}`, 'success');
    loadAll();
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName, color: newCatColor }),
    });
    setNewCatName('');
    notify('Category added!', 'success');
    loadAll();
  };

  const deleteCategory = async (cid: number) => {
    await apiFetch(`/api/admin/categories/${cid}`, { method: 'DELETE' });
    notify('Category deleted', 'info');
    loadAll();
  };

  const updateSetting = async (key: string, rawVal: string) => {
    const parsed = isNaN(Number(rawVal)) ? rawVal : Number(rawVal);
    await apiFetch(`/api/admin/settings/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value_json: parsed }),
    });
    notify(`Updated ${key}`, 'success');
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl flex items-center gap-2.5">
          <ShieldCheck className="w-7 h-7 text-emerald-400" /> Administration Console
        </h1>
        <p className="text-sm text-midnight-muted">
          Manage users, RBAC roles, quiz moderation, categories, platform rules, and audit logs
        </p>
      </div>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ['Total Users', overview.total_users],
            ['Active Users', overview.active_users],
            ['Published Quizzes', overview.published_quizzes],
            ['Total Attempts', overview.total_attempts],
            ['Multiplayer Rooms', overview.multiplayer_sessions],
            ['Open Reports', overview.open_reports],
          ].map(([label, val]) => (
            <div key={String(label)} className="p-4 rounded-2xl bg-midnight-card border border-midnight-border">
              <p className="text-xs text-midnight-muted">{label}</p>
              <p className="font-display font-bold text-2xl mt-1">{val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          ['users', 'Users', Users],
          ['quizzes', 'Quizzes', Sliders],
          ['reports', 'Reports', Flag],
          ['categories', 'Categories', FolderPlus],
          ['config', 'Config & Audit', Settings],
        ].map(([id, label, Icon]: any) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border ${
              tab === id
                ? 'bg-accent-purple text-white border-accent-purple shadow-glow'
                : 'bg-midnight-card border-midnight-border text-midnight-muted'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="rounded-2xl bg-midnight-card border border-midnight-border overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-midnight-border text-midnight-muted uppercase">
              <tr>
                <th className="p-4">User</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">XP / Lv</th>
                <th className="p-4">Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-midnight-border">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-4 font-semibold">{u.name} (@{u.username})</td>
                  <td className="p-4 text-midnight-muted">{u.email}</td>
                  <td className="p-4">
                    <select
                      value={u.role}
                      onChange={(e) => changeUserRole(u.id, e.target.value)}
                      className="px-2 py-1 rounded-lg bg-midnight-bg border border-midnight-border"
                    >
                      <option value="learner">learner</option>
                      <option value="educator">educator</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="p-4">{u.xp} XP · Lv.{u.level}</td>
                  <td className="p-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        u.account_status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {u.account_status}
                    </span>
                  </td>
                  <td className="p-4">
                    <button
                      onClick={() => toggleUserStatus(u)}
                      className="px-3 py-1 rounded-lg bg-midnight-bg border border-midnight-border hover:border-accent-cyan"
                    >
                      {u.account_status === 'active' ? 'Suspend' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'quizzes' && (
        <div className="rounded-2xl bg-midnight-card border border-midnight-border divide-y divide-midnight-border">
          {quizzes.map((q) => (
            <div key={q.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-sm">{q.title}</p>
                <p className="text-midnight-muted">
                  By @{q.creator} · {q.category} · {q.question_count} Qs · Status:{' '}
                  <strong className="text-accent-cyan">{q.moderation_status}</strong>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => moderateQuiz(q.id, 'approved')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                >
                  <Check className="w-3.5 h-3.5" /> Approve
                </button>
                <button
                  onClick={() => moderateQuiz(q.id, 'rejected')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30"
                >
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reports' && (
        <div className="rounded-2xl bg-midnight-card border border-midnight-border divide-y divide-midnight-border">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-xs text-midnight-muted">No reported content in queue.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold">Quiz #{r.quiz_id}: {r.reason}</p>
                  <p className="text-midnight-muted">{r.details}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-midnight-bg border border-midnight-border">
                    {r.status}
                  </span>
                  {r.status === 'open' && (
                    <>
                      <button
                        onClick={() => resolveReport(r.id, 'resolved')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold"
                      >
                        Resolve
                      </button>
                      <button
                        onClick={() => resolveReport(r.id, 'dismissed')}
                        className="px-2.5 py-1 rounded-lg bg-midnight-bg border border-midnight-border"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-4">
          <form onSubmit={addCategory} className="p-4 rounded-2xl bg-midnight-card border border-midnight-border flex flex-wrap gap-3">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name..."
              className="flex-1 px-3 py-2 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
            />
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-12 h-10 rounded-xl bg-midnight-bg border border-midnight-border p-1"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-accent-purple text-white text-xs font-semibold">
              Add Category
            </button>
          </form>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
            {categories.map((c) => (
              <div key={c.id} className="p-4 rounded-2xl bg-midnight-card border border-midnight-border flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="font-semibold">{c.name}</span>
                </div>
                <button onClick={() => deleteCategory(c.id)} className="text-rose-400 p-1">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
            <h3 className="font-display font-bold text-sm">Platform Configuration</h3>
            {settingsList.map((s) => (
              <div key={s.key} className="p-3 rounded-xl bg-midnight-bg border border-midnight-border flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-mono font-semibold text-accent-cyan">{s.key}</p>
                  <p className="text-midnight-muted text-[11px]">{s.description}</p>
                </div>
                <input
                  type="text"
                  defaultValue={String(s.value_json)}
                  onBlur={(e) => updateSetting(s.key, e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-midnight-card border border-midnight-border text-right font-mono"
                />
              </div>
            ))}
          </div>

          <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
            <h3 className="font-display font-bold text-sm">Recent Audit Logs</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-midnight-muted">No admin actions logged yet.</p>
              ) : (
                auditLogs.map((l) => (
                  <div key={l.id} className="p-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-[11px]">
                    <span className="font-bold text-accent-purple">{l.action}</span> · {l.target_type} #{l.target_id}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
