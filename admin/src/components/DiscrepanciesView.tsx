import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, XCircle, RefreshCw, ExternalLink, AlertCircle, Image as ImageIcon } from 'lucide-react';
import type { DiscrepancyItem } from '../types';
import { fetchDiscrepancies, reviewDiscrepancy } from '../lib/adminApi';

const STORE_LABELS: Record<string, string> = {
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  woolworths: 'Woolworths',
  shoprite: 'Shoprite',
  spar: 'SPAR',
  foodlovers: "Food Lover's",
  boxer: 'Boxer',
};

export function DiscrepanciesView() {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [items, setItems] = useState<DiscrepancyItem[]>([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const load = useCallback(async (filter: string) => {
    setLoading(true);
    try {
      const data = await fetchDiscrepancies(filter);
      setItems(data.discrepancies);
      setCounts(data.counts);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load discrepancy reports.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(statusFilter);
  }, [statusFilter, load]);

  const handleReview = async (
    report: DiscrepancyItem,
    decision: 'approved' | 'rejected',
    applyPrice: boolean
  ) => {
    setBusyId(report.id);
    setNotice(null);
    try {
      const res = await reviewDiscrepancy(report.id, {
        decision,
        applyPrice,
        reason: applyPrice
          ? `Approved shelf proof and applied R${report.reported_price.toFixed(2)}`
          : `Marked ${decision} via Admin Queue`,
      });
      setNotice({ type: 'ok', text: res.message });
      await load(statusFilter);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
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

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Shelf Price Discrepancy Queue</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review customer-submitted shelf photos and apply verified prices directly to <code>public.prices</code>.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#0A0A0A] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
                {st === 'pending' && counts.pending > 0 ? ` (${counts.pending})` : ''}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void load(statusFilter)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {loading ? 'Loading discrepancy reports...' : `No ${statusFilter === 'all' ? '' : statusFilter} discrepancy reports.`}
            </div>
          ) : (
            items.map((r) => (
              <div key={r.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  {r.shelf_photo_url ? (
                    <button
                      type="button"
                      onClick={() => setPreviewUrl(r.shelf_photo_url)}
                      className="w-16 h-16 rounded-xl border border-slate-200 overflow-hidden shrink-0 bg-slate-100 hover:opacity-90 cursor-pointer"
                    >
                      <img
                        src={r.shelf_photo_url}
                        alt="Shelf proof"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-400">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-bold text-slate-900">{r.product_name}</p>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {STORE_LABELS[r.store_id] || r.store_id}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                          r.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.status === 'rejected'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs">
                      <span className="font-bold text-emerald-700">
                        Reported: R{r.reported_price.toFixed(2)}
                      </span>
                      {r.current_catalog_price !== null && (
                        <span className="text-slate-500">
                          Current catalog: R{r.current_catalog_price.toFixed(2)}
                        </span>
                      )}
                      <span className="text-slate-400">
                        {new Date(r.created_at).toLocaleString()}
                      </span>
                    </div>
                    {r.shelf_photo_url && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(r.shelf_photo_url)}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Inspect shelf photo <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {r.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReview(r, 'approved', true)}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve &amp; Apply Price
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReview(r, 'rejected', false)}
                      className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={previewUrl}
            alt="Shelf proof enlarged"
            className="max-w-2xl max-h-[85vh] rounded-2xl shadow-2xl border border-white/20"
          />
        </div>
      )}
    </div>
  );
}
