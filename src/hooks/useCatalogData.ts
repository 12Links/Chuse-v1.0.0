import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product } from '../types';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';
import { classifyProductAisle, isProductAgeRestricted } from '../features/catalog/catalogUtils';
import { isSupabaseConfigured } from '../lib/supabase';

const CACHE_KEY = 'sa_price_compare_products_v3';
const CACHE_TS_KEY = 'sa_price_compare_products_ts_v3';
const PROD_API_FALLBACK = 'https://chuse-chi.vercel.app';
const META_ENV = (import.meta as any).env || {};
const LIVE_SHARD_BASE = isSupabaseConfigured
  ? `${String(META_ENV.VITE_SUPABASE_URL).replace(/\/$/, '')}/storage/v1/object/public/catalog-shards`
  : '';

const PRIORITY_SHARD_SLUGS = new Set([
  'milk-dairy-eggs',
  'bakery-bread',
  'pantry-staples',
  'meat-poultry',
  'beverages',
  'fresh-produce',
]);

interface CatalogManifestEntry {
  name?: string;
  slug?: string;
  count: number;
  file: string;
}

interface CatalogManifest {
  generatedAt?: string;
  publishedAt?: string;
  version?: number;
  totalProducts: number;
  categories: CatalogManifestEntry[] | Record<string, CatalogManifestEntry>;
}

function sanitizeProduct(p: Product): Product {
  const cleanCategory = classifyProductAisle(p.name, p.category);
  const cleanAgeRestricted = isProductAgeRestricted({ ...p, category: cleanCategory });
  if (p.category === cleanCategory && Boolean(p.isAgeRestricted) === cleanAgeRestricted) {
    return p;
  }
  return {
    ...p,
    category: cleanCategory,
    isAgeRestricted: cleanAgeRestricted,
  };
}

function sanitizeCatalog(items: Product[]): Product[] {
  return items.map(sanitizeProduct);
}

async function fetchJsonWithFallback(path: string, init?: RequestInit) {
  let res = await fetch(path, init);
  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
    res = await fetch(`${PROD_API_FALLBACK}${path}`, init);
  }
  return res;
}

function mergeUniqueProducts(existing: Product[], incoming: Product[]): Product[] {
  if (incoming.length === 0) return existing;
  if (existing.length === 0) return incoming;
  const map = new Map<string, Product>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, sanitizeProduct(item));
  return Array.from(map.values());
}

function resolveShardUrl(entryFile: string, isRemote: boolean, version?: number): string {
  const fileName = entryFile.split('/').pop() || entryFile;
  if (!isRemote || !LIVE_SHARD_BASE) return entryFile;
  const bust = version ? `?v=${version}` : '';
  return `${LIVE_SHARD_BASE}/${encodeURIComponent(fileName)}${bust}`;
}

const VISIBILITY_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;

export function useCatalogData() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      localStorage.removeItem('sa_price_compare_products_v2');
      const saved = localStorage.getItem(CACHE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 20) {
          return sanitizeCatalog(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [isCatalogFullyLoaded, setIsCatalogFullyLoaded] = useState<boolean>(false);
  const [isSearchingRealTime, setIsSearchingRealTime] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isLiveCatalog, setIsLiveCatalog] = useState<boolean>(false);
  const loadedManifestKeyRef = useRef<string | null>(null);
  const lastVisibilityCheckRef = useRef<number>(0);
  const isRefreshingRef = useRef<boolean>(false);

  const persistPopularCache = useCallback((updated: Product[]) => {
    try {
      const compactSample = updated.filter((p) => p.isPopular).slice(0, 600);
      if (compactSample.length > 0) {
        localStorage.setItem(CACHE_KEY, JSON.stringify(compactSample));
        localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const saveProducts = useCallback(
    (updated: Product[]) => {
      const clean = sanitizeCatalog(updated);
      setProducts(clean);
      persistPopularCache(clean);
    },
    [persistPopularCache]
  );

  const hydrateFromManifest = useCallback(
    async (
      manifestUrl: string,
      isRemote: boolean,
      isCancelled: () => boolean,
      backgroundRefresh = false
    ): Promise<boolean> => {
      const manifestRes = await fetch(manifestUrl, isRemote ? { cache: 'no-cache' } : undefined);
      if (!manifestRes.ok || manifestRes.headers.get('content-type')?.includes('text/html')) {
        return false;
      }

      const manifest: CatalogManifest = await manifestRes.json();
      const manifestKey = `${isRemote ? 'live' : 'local'}:${manifest.version || manifest.publishedAt || manifest.generatedAt || manifest.totalProducts}`;
      if (backgroundRefresh && loadedManifestKeyRef.current === manifestKey) {
        return true;
      }

      const rawEntries: CatalogManifestEntry[] = Array.isArray(manifest?.categories)
        ? manifest.categories
        : manifest?.categories && typeof manifest.categories === 'object'
          ? Object.entries(manifest.categories).map(([name, entry]) => ({
              name,
              slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
              ...entry,
            }))
          : [];

      if (rawEntries.length === 0) return false;

      const priorityEntries = rawEntries.filter((c) => PRIORITY_SHARD_SLUGS.has(c.slug || ''));
      const remainingEntries = rawEntries.filter((c) => !PRIORITY_SHARD_SLUGS.has(c.slug || ''));

      const priorityResults = await Promise.all(
        priorityEntries.map(async (entry) => {
          try {
            const url = resolveShardUrl(entry.file, isRemote, manifest.version);
            const res = await fetch(url);
            if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return [];
            const items = await res.json();
            return Array.isArray(items) ? sanitizeCatalog(items as Product[]) : [];
          } catch {
            return [];
          }
        })
      );

      let baseCatalog = priorityResults.flat();
      if (baseCatalog.length === 0) return false;

      if (!backgroundRefresh && !isCancelled()) {
        setProducts(baseCatalog);
        setIsLoadingCatalog(false);
        setIsLiveCatalog(isRemote);
        setLastSyncedAt(manifest.publishedAt || manifest.generatedAt || new Date().toISOString());
        persistPopularCache(baseCatalog);
      }

      for (let i = 0; i < remainingEntries.length; i += 3) {
        if (isCancelled()) break;
        const batch = remainingEntries.slice(i, i + 3);
        const batchResults = await Promise.all(
          batch.map(async (entry) => {
            try {
              const url = resolveShardUrl(entry.file, isRemote, manifest.version);
              const res = await fetch(url);
              if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return [];
              const items = await res.json();
              return Array.isArray(items) ? sanitizeCatalog(items as Product[]) : [];
            } catch {
              return [];
            }
          })
        );
        const batchFlat = batchResults.flat();
        if (batchFlat.length > 0 && !isCancelled()) {
          baseCatalog = mergeUniqueProducts(baseCatalog, batchFlat);
          if (!backgroundRefresh) {
            setProducts((prev) => mergeUniqueProducts(prev, batchFlat));
          }
        }
      }

      if (!isCancelled()) {
        loadedManifestKeyRef.current = manifestKey;
        if (backgroundRefresh) {
          setProducts(baseCatalog);
          setIsLiveCatalog(isRemote);
          setLastSyncedAt(manifest.publishedAt || manifest.generatedAt || new Date().toISOString());
          persistPopularCache(baseCatalog);
        }
      }

      return true;
    },
    [persistPopularCache]
  );

  useEffect(() => {
    let active = true;
    const isCancelled = () => !active;

    const loadCatalog = async () => {
      let loaded = false;

      // 1. Live cloud path: pull latest shards directly from Supabase Storage (no rebuilds or PRs)
      if (LIVE_SHARD_BASE) {
        try {
          loaded = await hydrateFromManifest(
            `${LIVE_SHARD_BASE}/manifest.json?t=${Date.now()}`,
            true,
            isCancelled
          );
        } catch {
          // Fall through to bundled offline shards
        }
      }

      // 2. Offline/bundle fallback: local /catalogs/manifest.json
      if (!loaded) {
        try {
          loaded = await hydrateFromManifest('/catalogs/manifest.json', false, isCancelled);
        } catch {
          // Fall through to /catalog.json
        }
      }

      // 3. Legacy fallback: bundled /catalog.json
      if (!loaded) {
        try {
          const localRes = await fetch('/catalog.json');
          if (localRes.ok && !localRes.headers.get('content-type')?.includes('text/html')) {
            const data = await localRes.json();
            if (Array.isArray(data) && data.length > 0) {
              loaded = true;
              const clean = sanitizeCatalog(data);
              if (active) {
                setProducts(clean);
                setIsLoadingCatalog(false);
              }
            }
          }
        } catch {
          // Continue to API fallback
        }
      }

      // 4. Remote API fallback if no shards or catalog.json existed
      if (!loaded) {
        try {
          const res = await fetchJsonWithFallback('/api/products');
          if (res.ok && !res.headers.get('content-type')?.includes('text/html')) {
            const payload = await res.json();
            const serverProds: Product[] = Array.isArray(payload)
              ? payload
              : Array.isArray(payload?.items)
                ? payload.items
                : [];

            if (active && serverProds.length > 0) {
              setProducts(sanitizeCatalog(serverProds));
            }
          }
        } catch {
          // Offline / local preview without backend
        }
      }

      if (active) {
        setIsLoadingCatalog(false);
        setIsCatalogFullyLoaded(true);
        setProducts((prev) => (prev.length > 0 ? prev : sanitizeCatalog(FALLBACK_PRODUCTS)));
      }
    };

    loadCatalog();

    // Auto-refresh live prices when user returns to the app tab or unlocks phone (throttled + version-checked)
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !LIVE_SHARD_BASE || isRefreshingRef.current) {
        return;
      }
      const now = Date.now();
      if (now - lastVisibilityCheckRef.current < VISIBILITY_REFRESH_COOLDOWN_MS) {
        return;
      }
      lastVisibilityCheckRef.current = now;
      isRefreshingRef.current = true;
      hydrateFromManifest(`${LIVE_SHARD_BASE}/manifest.json?t=${now}`, true, isCancelled, true)
        .catch(() => {})
        .finally(() => {
          isRefreshingRef.current = false;
        });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [hydrateFromManifest]);

  const searchRealStorePricing = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setIsSearchingRealTime(true);
    setSearchError(null);
    try {
      const res = await fetchJsonWithFallback('/api/products/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      if (!res.ok) {
        throw new Error('Could not reach the store price index.');
      }
      const newProducts: Product[] = await res.json();
      if (Array.isArray(newProducts) && newProducts.length > 0) {
        const cleaned = sanitizeCatalog(newProducts);
        setProducts((prev) => {
          const newIds = new Set(cleaned.map((p) => p.id));
          return [...cleaned, ...prev.filter((p) => !newIds.has(p.id))];
        });
      } else {
        setSearchError('No matching products found. Try everyday staples like milk, bread, or coffee.');
      }
    } catch (err: any) {
      const q = trimmed.toLowerCase();
      const fallbackMatches = sanitizeCatalog(
        FALLBACK_PRODUCTS.filter(
          (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
        )
      );
      if (fallbackMatches.length > 0) {
        setProducts((prev) => {
          const ids = new Set(fallbackMatches.map((p) => p.id));
          return [...fallbackMatches, ...prev.filter((p) => !ids.has(p.id))];
        });
      } else {
        setSearchError(err?.message || 'Could not reach the live price index.');
      }
    } finally {
      setIsSearchingRealTime(false);
    }
  }, []);

  return {
    products,
    isLoadingCatalog,
    isCatalogFullyLoaded,
    isSearchingRealTime,
    searchError,
    setSearchError,
    saveProducts,
    searchRealStorePricing,
    lastSyncedAt,
    isLiveCatalog,
  };
}
