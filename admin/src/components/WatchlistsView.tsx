import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Send, RefreshCw, CheckCircle2, AlertCircle, TrendingDown } from 'lucide-react';
import type { WatchlistRow } from '../types';
import { fetchWatchlists, sendTestAlertEmail, updateWatchlistRow } from '../lib/adminApi';

interface WatchlistsViewProps {
  defaultTestEmail: string;
}

export function WatchlistsView({ defaultTestEmail }: WatchlistsViewProps) {
  const [rows, setRows] = useState<WatchlistRow[]>([]);
  const [topTracked, setTopTracked] = useState<Array<{ productId: string; productName: string; watchers: number }>>([]);
  const [stats, setStats] = useState({ totalWatches: 0, alertsEnabled: 0, notifiedCount: 0 });
  const [resendConfigured, setResendConfigured] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testEmail, setTestEmail] = useState(defaultTestEmail);
  const [sendingTest, setSendingTest] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchWatchlists();
      setRows(data.watchlists);
      setTopTracked(data.topTracked);
      setStats(data.stats);
      setResendConfigured(data.resendConfigured);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load watchlists.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleAlert = async (row: WatchlistRow) => {
    try {
      await updateWatchlistRow(row.id, {
        emailAlertsEnabled: !row.email_alerts_enabled,
        reason: 'Toggled price-drop email alert via Admin Watchlists console',
      });
      setNotice({
        type: 'ok',
        text: `Price alerts ${!row.email_alerts_enabled ? 'enabled' : 'paused'} for ${row.email}.`,
      });
      await load();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Update failed.' });
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setNotice(null);
    try {
      const res = await sendTestAlertEmail(testEmail);
      setNotice({ type: 'ok', text: res.message });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not send test alert.' });
    } finally {
      setSendingTest(false);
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

      {/* Summary + Resend Test */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tracked Watches</span>
            <Bell className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-display tabular-nums">{stats.totalWatches}</p>
          <p className="text-[11px] text-slate-500">
            {stats.alertsEnabled} active alerts · {stats.notifiedCount} previously notified
          </p>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Resend Delivery Check</h3>
              <p className="text-[11px] text-slate-500">
                {resendConfigured
                  ? 'RESEND_API_KEY is active. Send a test email to confirm price-drop alert delivery.'
                  : 'Add RESEND_API_KEY to your admin Vercel project env vars to enable live test sends.'}
              </p>
            </div>
          </div>
          <form onSubmit={handleSendTest} className="flex gap-2 mt-2">
            <input
              type="email"
              required
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="info@12links.co.za"
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
            />
            <button
              type="submit"
              disabled={sendingTest || !resendConfigured}
              className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingTest ? 'Sending...' : 'Send Test Email'}
            </button>
          </form>
        </div>
      </div>

      {/* Top Tracked Staples */}
      {topTracked.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 mb-3">
            <TrendingDown className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-900">Most Watched Staples</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {topTracked.map((item) => (
              <span
                key={item.productId}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              >
                <span className="font-semibold text-slate-800">{item.productName}</span>
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 tabular-nums">
                  {item.watchers}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Watchlist Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Customer Saved Watchlist Items</h3>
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

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Customer</th>
                <th className="px-5 py-3 font-semibold">Product</th>
                <th className="px-5 py-3 font-semibold">Baseline Price</th>
                <th className="px-5 py-3 font-semibold">Last Alert</th>
                <th className="px-5 py-3 font-semibold text-right">Email Alerts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                    {loading ? 'Loading watchlists...' : 'No customers have saved watched items yet.'}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-slate-700">{row.email}</td>
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {row.product_name || row.product_id}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-slate-700">
                      {row.last_known_price ? `R${Number(row.last_known_price).toFixed(2)}` : 'Pending sync'}
                    </td>
                    <td className="px-5 py-3 text-slate-500 whitespace-nowrap">
                      {row.last_notified_at ? new Date(row.last_notified_at).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleToggleAlert(row)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                          row.email_alerts_enabled
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {row.email_alerts_enabled ? 'Enabled' : 'Paused'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
