import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Search,
  RefreshCw,
  LogOut,
  ShieldCheck,
  AlertTriangle,
  History,
  ChevronRight,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { fetchAdminMe, fetchAuditLogs, fetchCustomers } from './lib/adminApi';
import type { AdminProfile, AuditLogEntry, CustomerListItem, DirectoryStats } from './types';
import { AdminLogin } from './components/AdminLogin';
import { CustomerDrawer } from './components/CustomerDrawer';
import { AuditLogView } from './components/AuditLogView';

export default function App() {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<'customers' | 'audit'>('customers');
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [stats, setStats] = useState<DirectoryStats>({
    totalUsers: 0,
    unverifiedCount: 0,
    suspendedCount: 0,
  });
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const verifyAdminSession = useCallback(async () => {
    setCheckingAuth(true);
    setAuthError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setAdmin(null);
        return;
      }

      const me = await fetchAdminMe();
      setAdmin(me.admin);
    } catch (err: any) {
      setAdmin(null);
      setAuthError(err?.message || 'Access denied.');
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  const loadCustomers = useCallback(async (query = '') => {
    setLoadingCustomers(true);
    try {
      const data = await fetchCustomers(query);
      setCustomers(data.users);
      setStats(data.stats);
    } catch (err: any) {
      console.error('Load customers failed:', err);
    } finally {
      setLoadingCustomers(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const data = await fetchAuditLogs(80);
      setAuditLogs(data.logs);
    } catch (err: any) {
      console.error('Load logs failed:', err);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    void verifyAdminSession();
  }, [verifyAdminSession]);

  useEffect(() => {
    if (!admin) return;
    void loadCustomers(search);
  }, [admin, loadCustomers]);

  useEffect(() => {
    if (admin && view === 'audit') {
      void loadLogs();
    }
  }, [admin, view, loadLogs]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setAdmin(null);
    setSelectedUserId(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] text-xs text-slate-500">
        Verifying admin session...
      </div>
    );
  }

  if (!admin) {
    return <AdminLogin authError={authError} onSignedIn={() => void verifyAdminSession()} />;
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#111827]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xl font-extrabold font-display tracking-tight text-[#0A0A0A]">
              chuse<span className="text-[#FFE600]">.</span>
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0A0A0A] text-white">
              Support Admin
            </span>
          </div>

          <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setView('customers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                view === 'customers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Customers
            </button>
            <button
              type="button"
              onClick={() => setView('audit')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                view === 'audit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Audit Log
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-800">{admin.email}</p>
              <p className="text-[11px] text-slate-500 capitalize">{admin.role.replace('_', ' ')}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500 font-medium">Registered Customers</p>
            <p className="text-2xl font-bold font-display text-slate-900 mt-1 tabular-nums">
              {stats.totalUsers}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-start justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">Unverified Emails</p>
              <p className="text-2xl font-bold font-display text-amber-700 mt-1 tabular-nums">
                {stats.unverifiedCount}
              </p>
            </div>
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-start justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">Suspended Accounts</p>
              <p className="text-2xl font-bold font-display text-slate-900 mt-1 tabular-nums">
                {stats.suspendedCount}
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
          </div>
        </div>

        {view === 'customers' ? (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {/* Search Toolbar */}
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadCustomers(search);
                }}
                className="relative flex-1 max-w-md"
              >
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by email, name, phone, province, or UUID..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15"
                />
              </form>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadCustomers(search)}
                  disabled={loadingCustomers}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCustomers ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Customers Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Customer</th>
                    <th className="px-5 py-3 font-semibold">Region</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Last Sign-In</th>
                    <th className="px-5 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                        {loadingCustomers ? 'Loading customers...' : 'No matching customers found.'}
                      </td>
                    </tr>
                  ) : (
                    customers.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedUserId(c.id)}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{c.displayName}</span>
                            {c.adminRole && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-900 text-white">
                                {c.adminRole}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-500 mt-0.5">{c.email}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">{c.province}</td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                c.emailConfirmed
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {c.emailConfirmed ? 'Verified' : 'Unverified'}
                            </span>
                            {c.isBanned && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                                Suspended
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">
                          {c.lastSignInAt ? new Date(c.lastSignInAt).toLocaleDateString() : 'Never'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                            Manage
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <AuditLogView logs={auditLogs} loading={loadingLogs} onRefresh={() => void loadLogs()} />
        )}
      </main>

      {selectedUserId && (
        <CustomerDrawer
          userId={selectedUserId}
          currentAdminUid={admin.uid}
          onClose={() => setSelectedUserId(null)}
          onUpdated={() => void loadCustomers(search)}
        />
      )}
    </div>
  );
}
