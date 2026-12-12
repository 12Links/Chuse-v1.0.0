import { useCallback, useEffect, useState } from 'react';
import type { Product } from '../types';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';

const CACHE_KEY = 'sa_price_compare_products_v2';
const CACHE_TS_KEY = 'sa_price_compare_products_ts';
const PROD_API_FALLBACK = 'https://chuse-chi.vercel.app';

const PRIORITY_SHARD_SLUGS = new Set([
  'milk-dairy-eggs',
  'bakery',
  'food-cupboard',
  'meat-poultry-seafood',
  'beverages',
  'fresh-fruit-vegetables',
]);

interface CatalogManifestEntry {
  name: string;
  slug: string;
  count: number;
  file: string;
}

interface CatalogManifest {
  generatedAt: string;
  totalProducts: number;
  categories: CatalogManifestEntry[];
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
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

export function useCatalogData() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(CACHE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 20) {
          return parsed;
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
      // Cache only popular/core staples (up to 600 items) so mobile localStorage never hits 5MB quota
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
      setProducts(updated);
      persistPopularCache(updated);
    },
    [persistPopularCache]
  );

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      let loadedFromShards = false;
      let baseCatalog: Product[] = [];

      // 1. Fast path: load manifest.json and hydrate priority staple shards first
      try {
        const manifestRes = await fetch('/catalogs/manifest.json');
        if (manifestRes.ok && !manifestRes.headers.get('content-type')?.includes('text/html')) {
          const manifest: CatalogManifest = await manifestRes.json();
          if (Array.isArray(manifest?.categories) && manifest.categories.length > 0) {
            const priorityEntries = manifest.categories.filter((c) => PRIORITY_SHARD_SLUGS.has(c.slug));
            const remainingEntries = manifest.categories.filter((c) => !PRIORITY_SHARD_SLUGS.has(c.slug));

            const priorityResults = await Promise.all(
              priorityEntries.map(async (entry) => {
                try {
                  const res = await fetch(entry.file);
                  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return [];
                  const items = await res.json();
                  return Array.isArray(items) ? (items as Product[]) : [];
                } catch {
                  return [];
                }
              })
            );

            baseCatalog = priorityResults.flat();
            if (baseCatalog.length > 0 && active) {
              loadedFromShards = true;
              setProducts(baseCatalog);
              setIsLoadingCatalog(false);
              persistPopularCache(baseCatalog);
            }

            // Stream remaining category shards in batches of 3 so UI stays 60fps responsive
            for (let i = 0; i < remainingEntries.length; i += 3) {
              if (!active) break;
              const batch = remainingEntries.slice(i, i + 3);
              const batchResults = await Promise.all(
                batch.map(async (entry) => {
                  try {
                    const res = await fetch(entry.file);
                    if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return [];
                    const items = await res.json();
                    return Array.isArray(items) ? (items as Product[]) : [];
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
        // Fall through to monolithic catalog.json fallback
      }

      // 2. Fallback: load bundled /catalog.json if shards were unavailable
      if (!loadedFromShards) {
        try {
          const localRes = await fetch('/catalog.json');
          if (localRes.ok && !localRes.headers.get('content-type')?.includes('text/html')) {
            const data = await localRes.json();
            if (Array.isArray(data) && data.length > 0) {
              baseCatalog = data;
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

      // 3. Merge live server price overrides from /api/products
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
            setProducts((prev) => {
              const current = prev.length > 0 ? prev : baseCatalog;
              if (serverProds.length >= current.length) {
                return serverProds;
              }
              const serverMap = new Map(serverProds.map((p) => [p.id, p]));
              return current.map((item) => serverMap.get(item.id) || item);
            });
          }
        }
      } catch {
        // Offline / local preview without backend
      } finally {
        if (active) {
          setIsLoadingCatalog(false);
          setIsCatalogFullyLoaded(true);
          setProducts((prev) => (prev.length > 0 ? prev : FALLBACK_PRODUCTS));
        }
      }
    };

    loadCatalog();

    return () => {
      active = false;
    };
  }, [persistPopularCache]);

  const searchRealStorePricing = useCallback(
    async (query: string) => {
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
          setProducts((prev) => {
            const newIds = new Set(newProducts.map((p) => p.id));
            return [...newProducts, ...prev.filter((p) => !newIds.has(p.id))];
          });
        } else {
          setSearchError('No matching products found. Try everyday staples like milk, bread, or coffee.');
        }
      } catch (err: any) {
        const q = trimmed.toLowerCase();
        const fallbackMatches = FALLBACK_PRODUCTS.filter(
          (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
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
    },
    []
  );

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
