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
  Flag,
  Tag,
  Bell,
  UserCog,
  Activity,
  LifeBuoy,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { fetchAdminMe, fetchAuditLogs, fetchCustomers, fetchSupportTickets } from './lib/adminApi';
import type { AdminProfile, AuditLogEntry, CustomerListItem, DirectoryStats } from './types';
import { AdminLogin } from './components/AdminLogin';
import { CustomerDrawer } from './components/CustomerDrawer';
import { AuditLogView } from './components/AuditLogView';
import { DiscrepanciesView } from './components/DiscrepanciesView';
import { CatalogEditorView } from './components/CatalogEditorView';
import { WatchlistsView } from './components/WatchlistsView';
import { TeamManagementView } from './components/TeamManagementView';
import { PlatformHealthView } from './components/PlatformHealthView';
import { SupportTicketsView } from './components/SupportTicketsView';

type AdminTab =
  | 'customers'
  | 'tickets'
  | 'discrepancies'
  | 'catalog'
  | 'watchlists'
  | 'team'
  | 'health'
  | 'audit';

export default function App() {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<AdminTab>('customers');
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
  const [openTicketCount, setOpenTicketCount] = useState(0);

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
    void fetchSupportTickets('open')
      .then((res) => setOpenTicketCount(res.counts.open))
      .catch(() => {});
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

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy, badge: openTicketCount },
    { id: 'discrepancies', label: 'Discrepancies', icon: Flag },
    { id: 'catalog', label: 'Catalog', icon: Tag },
    { id: 'watchlists', label: 'Price Alerts', icon: Bell },
    { id: 'team', label: 'Admin Staff', icon: UserCog },
    { id: 'health', label: 'Health', icon: Activity },
    { id: 'audit', label: 'Audit Log', icon: History },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#111827]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xl font-extrabold font-display tracking-tight text-[#0A0A0A]">
              chuse<span className="text-[#FFE600]">.</span>
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0A0A0A] text-white">
              Ops Admin
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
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

        {/* Navigation Strip */}
        <div className="border-t border-slate-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0A0A0A] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`ml-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                        active ? 'bg-[#FFE600] text-[#0A0A0A]' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {view === 'customers' && (
          <>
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
                            <span className="font-semibold text-slate-900">{c.displayName}</span>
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
          </>
        )}

        {view === 'tickets' && (
          <SupportTicketsView
            onOpenCustomerDrawer={(customerId) => setSelectedUserId(customerId)}
            onOpenCountChange={setOpenTicketCount}
          />
        )}
        {view === 'discrepancies' && <DiscrepanciesView />}
        {view === 'catalog' && <CatalogEditorView adminRole={admin.role} />}
        {view === 'watchlists' && <WatchlistsView defaultTestEmail={admin.email} />}
        {view === 'team' && <TeamManagementView currentAdmin={admin} />}
        {view === 'health' && <PlatformHealthView />}
        {view === 'audit' && (
          <AuditLogView logs={auditLogs} loading={loadingLogs} onRefresh={() => void loadLogs()} />
        )}
      </main>

      {selectedUserId && (
        <CustomerDrawer
          userId={selectedUserId}
          currentAdmin={admin}
          onClose={() => setSelectedUserId(null)}
          onUpdated={() => void loadCustomers(search)}
        />
      )}
    </div>
  );
}
