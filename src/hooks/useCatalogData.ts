import { useCallback, useEffect, useState } from 'react';
import type { Product } from '../types';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';

const CACHE_KEY = 'sa_price_compare_products';
const CACHE_TS_KEY = 'sa_price_compare_products_ts';
const PROD_API_FALLBACK = 'https://chuse-chi.vercel.app';

async function fetchJsonWithFallback(path: string, init?: RequestInit) {
  let res = await fetch(path, init);
  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) {
    res = await fetch(`${PROD_API_FALLBACK}${path}`, init);
  }
  return res;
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
  const [isSearchingRealTime, setIsSearchingRealTime] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const saveProducts = useCallback((updated: Product[]) => {
    setProducts(updated);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(updated));
      localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
    } catch {
      // Ignore quota exceeded on 9,000+ SKU catalog
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      let baseCatalog: Product[] = [];

      // 1. Load bundled 9,022-SKU catalog first (instant on Web + Capacitor Android/iOS)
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

      // 2. Fetch live server updates; only replace if server has a full catalog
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
            if (serverProds.length >= baseCatalog.length) {
              setProducts(serverProds);
            } else if (baseCatalog.length > 0) {
              const serverMap = new Map(serverProds.map((p) => [p.id, p]));
              setProducts(baseCatalog.map((item) => serverMap.get(item.id) || item));
            } else {
              setProducts(serverProds);
            }
          }
        }
      } catch {
        // Offline / local preview without backend
      } finally {
        if (active) {
          setIsLoadingCatalog(false);
          setProducts((prev) => (prev.length > 0 ? prev : FALLBACK_PRODUCTS));
        }
      }
    };

    loadCatalog();

    return () => {
      active = false;
    };
  }, []);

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
    isSearchingRealTime,
    searchError,
    setSearchError,
    saveProducts,
    searchRealStorePricing,
  };
}
