import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2, ShieldCheck, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import type { AdminProfile, AdminTeamMember } from '../types';
import { addAdminMember, fetchAdminTeam, removeAdminMember, updateAdminMember } from '../lib/adminApi';

interface TeamManagementViewProps {
  currentAdmin: AdminProfile;
}

export function TeamManagementView({ currentAdmin }: TeamManagementViewProps) {
  const isSuperAdmin = currentAdmin.role === 'super_admin';
  const [team, setTeam] = useState<AdminTeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminTeamMember['role']>('support');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminTeam();
      setTeam(data.team);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load admin team.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await addAdminMember({
        email: email.trim(),
        role,
        reason: `Added as ${role} via Admin Team console`,
      });
      setNotice({ type: 'ok', text: res.message });
      setEmail('');
      await load();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to add teammate.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (member: AdminTeamMember, nextRole: AdminTeamMember['role']) => {
    setNotice(null);
    try {
      await updateAdminMember(member.user_id, { role: nextRole, reason: `Role changed to ${nextRole}` });
      setNotice({ type: 'ok', text: `Updated ${member.email} to ${nextRole.replace('_', ' ')}.` });
      await load();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not update role.' });
    }
  };

  const handleToggleActive = async (member: AdminTeamMember) => {
    setNotice(null);
    try {
      await updateAdminMember(member.user_id, {
        isActive: !member.is_active,
        reason: !member.is_active ? 'Reactivated admin access' : 'Deactivated admin access',
      });
      setNotice({
        type: 'ok',
        text: `${member.email} is now ${!member.is_active ? 'active' : 'deactivated'}.`,
      });
      await load();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not update status.' });
    }
  };

  const handleRemove = async (member: AdminTeamMember) => {
    if (!window.confirm(`Remove ${member.email} from Admin Portal access?`)) return;
    setNotice(null);
    try {
      const res = await removeAdminMember(member.user_id, 'Removed via Admin Team console');
      setNotice({ type: 'ok', text: res.message });
      await load();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not remove teammate.' });
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          className={`rounded-xl p-3 text-xs flex items-center gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Role Guide & Add Teammate */}
      {isSuperAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Add Support or Admin Teammate</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Teammates sign in with a passwordless 6-digit email code — no shared passwords.
            </p>
          </div>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@12links.co.za"
              className="sm:col-span-6 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AdminTeamMember['role'])}
              className="sm:col-span-3 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
            >
              <option value="support">Support (reset, login help, details)</option>
              <option value="admin">Admin (+ catalog, suspend, delete)</option>
              <option value="super_admin">Super Admin (+ manage team)</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="sm:col-span-3 px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {submitting ? 'Adding...' : 'Add Member'}
            </button>
          </form>
        </div>
      )}

      {/* Team Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">Authorized Admin Accounts</h3>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {team.map((m) => {
            const isSelf = m.user_id === currentAdmin.uid;
            return (
              <div key={m.user_id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{m.email}</span>
                    {isSelf && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-900 text-white">
                        You
                      </span>
                    )}
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        m.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {m.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    <span className="font-mono">{m.user_id}</span>
                    {m.lastSignInAt
                      ? ` · Last login ${new Date(m.lastSignInAt).toLocaleString()}`
                      : ' · Never signed in'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    disabled={!isSuperAdmin || isSelf}
                    value={m.role}
                    onChange={(e) => void handleRoleChange(m, e.target.value as AdminTeamMember['role'])}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs disabled:opacity-60"
                  >
                    <option value="support">Support</option>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>

                  {isSuperAdmin && !isSelf && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(m)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
                      >
                        {m.is_active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemove(m)}
                        title="Remove admin access"
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
