import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, Sparkles, Database, Server, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { HealthOverview } from '../types';
import { fetchHealthOverview } from '../lib/adminApi';

export function PlatformHealthView() {
  const [health, setHealth] = useState<HealthOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (withAiProbe = false) => {
    if (withAiProbe) setTestingAi(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await fetchHealthOverview(withAiProbe);
      setHealth(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to check platform health.');
    } finally {
      setLoading(false);
      setTestingAi(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Live Platform &amp; AI Health</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time status of Chuse Node BFF, Python Intelligence, Gemini AI, and Supabase tables.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={testingAi || loading}
            onClick={() => void load(true)}
            className="px-3.5 py-2 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFE600]" />
            {testingAi ? 'Testing Gemini AI...' : 'Test Live Gemini AI'}
          </button>
          <button
            type="button"
            disabled={loading || testingAi}
            onClick={() => void load(false)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>
      )}

      {health && (
        <>
          {/* Services */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-slate-500" /> Node BFF API
                </span>
                {health.services.nodeBff.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-500" />
                )}
              </div>
              <p className="text-xs text-slate-600">
                Status: <strong>{health.services.nodeBff.ok ? 'Online' : 'Degraded'}</strong> ({health.services.nodeBff.latencyMs}ms)
              </p>
              <p className="text-[11px] text-slate-500">
                Catalog SKUs loaded: {health.services.nodeBff.catalogCount?.toLocaleString() ?? '—'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-slate-500" /> Python Intelligence
                </span>
                {health.services.pythonIntelligence.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-500" />
                )}
              </div>
              <p className="text-xs text-slate-600">
                Status: <strong>{health.services.pythonIntelligence.ok ? 'Healthy' : 'Offline'}</strong> ({health.services.pythonIntelligence.latencyMs}ms)
              </p>
              <p className="text-[11px] text-slate-500">
                Gemini Key Configured: {health.services.pythonIntelligence.geminiConfigured ? 'Yes' : 'No'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" /> Live Gemini Probe
                </span>
                {health.services.aiProbe ? (
                  health.services.aiProbe.source === 'gemini' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                  )
                ) : null}
              </div>
              {health.services.aiProbe ? (
                <>
                  <p className="text-xs text-slate-600">
                    Source: <strong className="font-mono">{health.services.aiProbe.source}</strong> ({health.services.aiProbe.latencyMs}ms)
                  </p>
                  {health.services.aiProbe.fallbackReason && (
                    <p className="text-[11px] text-amber-700 font-mono">
                      Reason: {health.services.aiProbe.fallbackReason}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-400">
                  Click &ldquo;Test Live Gemini AI&rdquo; to run an end-to-end inference check.
                </p>
              )}
            </div>
          </div>

          {/* Database Metrics */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-600" /> Live Supabase Database Snapshot
              </h3>
              <span className="text-[11px] text-slate-400">
                Latest price sync:{' '}
                {health.database.latestPriceSyncAt
                  ? new Date(health.database.latestPriceSyncAt).toLocaleString()
                  : 'Unknown'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Products', value: health.database.products.toLocaleString() },
                { label: 'Store Prices', value: health.database.prices.toLocaleString() },
                { label: 'Pending Reports', value: health.database.pendingDiscrepancies.toLocaleString() },
                { label: 'Price Watches', value: health.database.savedWatches.toLocaleString() },
                { label: 'Saved Baskets', value: health.database.baskets.toLocaleString() },
                { label: 'Shopping Lists', value: health.database.shoppingLists.toLocaleString() },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[11px] text-slate-500">{stat.label}</p>
                  <p className="text-lg font-bold font-display text-slate-900 mt-0.5 tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
