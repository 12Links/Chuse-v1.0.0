import { useCallback, useEffect, useState } from 'react';
import type { Product } from '../types';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';
import { classifyProductAisle, isProductAgeRestricted } from '../features/catalog/catalogUtils';

const CACHE_KEY = 'sa_price_compare_products_v3';
const CACHE_TS_KEY = 'sa_price_compare_products_ts_v3';
const PROD_API_FALLBACK = 'https://chuse-chi.vercel.app';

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
  generatedAt: string;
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

export function useCatalogData() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      // Clear legacy v2 cache with uncleaned categories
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

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      let loadedFromLocal = false;
      let baseCatalog: Product[] = [];

      // 1. Fast path: load local /catalogs/manifest.json and hydrate shards
      try {
        const manifestRes = await fetch('/catalogs/manifest.json');
        if (manifestRes.ok && !manifestRes.headers.get('content-type')?.includes('text/html')) {
          const manifest: CatalogManifest = await manifestRes.json();
          const rawEntries: CatalogManifestEntry[] = Array.isArray(manifest?.categories)
            ? manifest.categories
            : manifest?.categories && typeof manifest.categories === 'object'
              ? Object.entries(manifest.categories).map(([name, entry]) => ({
                  name,
                  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
                  ...entry,
                }))
              : [];

          if (rawEntries.length > 0) {
            const priorityEntries = rawEntries.filter((c) => PRIORITY_SHARD_SLUGS.has(c.slug || ''));
            const remainingEntries = rawEntries.filter((c) => !PRIORITY_SHARD_SLUGS.has(c.slug || ''));

            const priorityResults = await Promise.all(
              priorityEntries.map(async (entry) => {
                try {
                  const res = await fetch(entry.file);
                  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return [];
                  const items = await res.json();
                  return Array.isArray(items) ? sanitizeCatalog(items as Product[]) : [];
                } catch {
                  return [];
                }
              })
            );

            baseCatalog = priorityResults.flat();
            if (baseCatalog.length > 0 && active) {
              loadedFromLocal = true;
              setProducts(baseCatalog);
              setIsLoadingCatalog(false);
              persistPopularCache(baseCatalog);
            }

            for (let i = 0; i < remainingEntries.length; i += 3) {
              if (!active) break;
              const batch = remainingEntries.slice(i, i + 3);
              const batchResults = await Promise.all(
                batch.map(async (entry) => {
                  try {
                    const res = await fetch(entry.file);
                    if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return [];
                    const items = await res.json();
                    return Array.isArray(items) ? sanitizeCatalog(items as Product[]) : [];
                  } catch {
                    return [];
                  }
                })
              );
              const batchFlat = batchResults.flat();
              if (batchFlat.length > 0 && active) {
                baseCatalog = mergeUniqueProducts(baseCatalog, batchFlat);
                setProducts((prev) => mergeUniqueProducts(prev, batchFlat));
              }
            }
          }
        }
      } catch {
        // Fall through to bundled /catalog.json
      }

      // 2. Fallback: load bundled /catalog.json
      if (!loadedFromLocal) {
        try {
          const localRes = await fetch('/catalog.json');
          if (localRes.ok && !localRes.headers.get('content-type')?.includes('text/html')) {
            const data = await localRes.json();
            if (Array.isArray(data) && data.length > 0) {
              loadedFromLocal = true;
              baseCatalog = sanitizeCatalog(data);
              if (active) {
                setProducts(baseCatalog);
                setIsLoadingCatalog(false);
              }
            }
          }
        } catch {
          // Continue to API fallback
        }
      }

      // 3. Only fetch remote /api/products if local catalog was missing (never overwrite fresh local catalog with stale prod data)
      if (!loadedFromLocal) {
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

    return () => {
      active = false;
    };
  }, [persistPopularCache]);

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
  };
}