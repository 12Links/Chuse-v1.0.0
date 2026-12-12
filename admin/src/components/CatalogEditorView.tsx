import React, { useCallback, useEffect, useState } from 'react';
import { Search, Tag, Save, ChevronDown, ChevronUp, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import type { AdminProfile, CatalogProductItem } from '../types';
import { fetchCatalog, updateCatalogPrice } from '../lib/adminApi';

const ALL_STORES = [
  { id: 'checkers', label: 'Checkers' },
  { id: 'pnp', label: 'Pick n Pay' },
  { id: 'woolworths', label: 'Woolworths' },
  { id: 'shoprite', label: 'Shoprite' },
  { id: 'spar', label: 'SPAR' },
  { id: 'foodlovers', label: "Food Lover's" },
  { id: 'boxer', label: 'Boxer' },
];

const CATEGORIES = [
  'All',
  'Fresh Fruit & Vegetables',
  'Meat, Poultry & Seafood',
  'Milk, Dairy & Eggs',
  'Bakery',
  'Food Cupboard',
  'Frozen Food',
  'Beverages',
  'Chocolates, Chips & Snacks',
  'Liquor',
  'Baby',
  'Personal Care & Health',
  'Household & Cleaning',
  'Pet Care',
  'Home & Outdoor',
];

interface CatalogEditorViewProps {
  adminRole: AdminProfile['role'];
}

export function CatalogEditorView({ adminRole }: CatalogEditorViewProps) {
  const canEdit = adminRole === 'super_admin' || adminRole === 'admin';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [specialsOnly, setSpecialsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<CatalogProductItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { price: string; onSpecial: boolean; specialDetail: string; inStock: boolean }>
  >({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchCatalog({ q: query, category, specialsOnly, page, limit: 20 });
      setProducts(data.products);
      setTotal(data.total);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load catalog.' });
    } finally {
      setLoading(false);
    }
  }, [query, category, specialsOnly, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleExpand = (product: CatalogProductItem) => {
    if (expandedId === product.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(product.id);
    const nextDrafts: typeof drafts = {};
    for (const store of ALL_STORES) {
      const existing = product.prices.find((pr) => pr.store_id === store.id);
      nextDrafts[`${product.id}:${store.id}`] = {
        price: existing ? String(existing.price) : '',
        onSpecial: Boolean(existing?.on_special),
        specialDetail: existing?.special_detail || '',
        inStock: existing ? existing.in_stock !== false : true,
      };
    }
    setDrafts((prev) => ({ ...prev, ...nextDrafts }));
  };

  const handleSaveStorePrice = async (productId: string, storeId: string) => {
    const key = `${productId}:${storeId}`;
    const draft = drafts[key];
    if (!draft) return;

    const numericPrice = Number(draft.price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setNotice({ type: 'err', text: 'Enter a valid ZAR price greater than 0.' });
      return;
    }

    setSavingKey(key);
    setNotice(null);
    try {
      const res = await updateCatalogPrice(productId, storeId, {
        price: numericPrice,
        onSpecial: draft.onSpecial,
        specialDetail: draft.specialDetail,
        inStock: draft.inStock,
        reason: 'Manual price/special update in Admin Catalog Editor',
      });
      setNotice({ type: 'ok', text: res.message });
      await load();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update price.' });
    } finally {
      setSavingKey(null);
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
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void load();
            }}
            className="flex flex-col sm:flex-row gap-2 flex-1"
          >
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 15,500+ SKUs by name or barcode..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15"
              />
            </div>

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={specialsOnly}
                onChange={(e) => {
                  setSpecialsOnly(e.target.checked);
                  setPage(1);
                }}
              />
              <Tag className="w-3.5 h-3.5 text-emerald-600" />
              Specials only
            </label>
          </form>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="tabular-nums font-medium">{total.toLocaleString()} SKUs</span>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {products.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {loading ? 'Searching live Supabase catalog...' : 'No matching products found.'}
            </div>
          ) : (
            products.map((product) => {
              const isOpen = expandedId === product.id;
              const cheapest = product.prices.find((p) => p.in_stock && p.price > 0);
              const specialsCount = product.prices.filter((p) => p.on_special).length;

              return (
                <div key={product.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => toggleExpand(product)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">{product.name}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {product.category}
                        </span>
                        {specialsCount > 0 && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                            {specialsCount} special{specialsCount > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                        {product.barcode ? `Barcode: ${product.barcode} · ` : ''}
                        {product.prices.length} store prices
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {cheapest && (
                        <div className="text-right">
                          <p className="text-xs font-bold text-emerald-700 tabular-nums">
                            From R{cheapest.price.toFixed(2)}
                          </p>
                          <p className="text-[11px] text-slate-400 capitalize">{cheapest.store_id}</p>
                        </div>
                      )}
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 bg-slate-50/80 border-t border-slate-100 space-y-2">
                      {!canEdit && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                          Read-only for support role. Only <strong>admin</strong> or <strong>super_admin</strong> can edit live catalog prices.
                        </p>
                      )}
                      <div className="grid grid-cols-1 gap-2">
                        {ALL_STORES.map((store) => {
                          const key = `${product.id}:${store.id}`;
                          const draft = drafts[key] || {
                            price: '',
                            onSpecial: false,
                            specialDetail: '',
                            inStock: true,
                          };

                          return (
                            <div
                              key={store.id}
                              className="rounded-xl border border-slate-200 bg-white p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs"
                            >
                              <div className="md:col-span-2 font-semibold text-slate-800">
                                {store.label}
                              </div>
                              <div className="md:col-span-2">
                                <input
                                  type="number"
                                  step="0.01"
                                  disabled={!canEdit}
                                  value={draft.price}
                                  onChange={(e) =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [key]: { ...draft, price: e.target.value },
                                    }))
                                  }
                                  placeholder="Price ZAR"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                                />
                              </div>
                              <div className="md:col-span-4">
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={draft.specialDetail}
                                  onChange={(e) =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [key]: { ...draft, specialDetail: e.target.value },
                                    }))
                                  }
                                  placeholder="Promo note (e.g. Xtra Savings 2 for R34)"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                                />
                              </div>
                              <div className="md:col-span-2 flex items-center gap-3">
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={!canEdit}
                                    checked={draft.onSpecial}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [key]: { ...draft, onSpecial: e.target.checked },
                                      }))
                                    }
                                  />
                                  <span>Special</span>
                                </label>
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={!canEdit}
                                    checked={draft.inStock}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [key]: { ...draft, inStock: e.target.checked },
                                      }))
                                    }
                                  />
                                  <span>Stock</span>
                                </label>
                              </div>
                              <div className="md:col-span-2 flex justify-end">
                                <button
                                  type="button"
                                  disabled={!canEdit || savingKey === key}
                                  onClick={() => void handleSaveStorePrice(product.id, store.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-40 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Save className="w-3 h-3" />
                                  {savingKey === key ? 'Saving...' : 'Save'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-slate-500">Page {page}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 font-semibold cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 20 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 font-semibold cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
