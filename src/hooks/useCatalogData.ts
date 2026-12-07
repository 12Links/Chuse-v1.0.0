import { useCallback, useEffect, useState } from 'react';
import type { Product } from '../types';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';

const CACHE_KEY = 'sa_price_compare_products';
const CACHE_TS_KEY = 'sa_price_compare_products_ts';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes fresh window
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
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(CACHE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return false;
      }
    } catch {
      // Ignore
    }
    return true;
  });

  const [isSearchingRealTime, setIsSearchingRealTime] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const saveProducts = useCallback((updated: Product[]) => {
    setProducts(updated);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(updated));
      localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
    } catch {
      // Quota exceeded on private browsing
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      try {
        const res = await fetchJsonWithFallback('/api/products');
        if (res.ok) {
          const payload = await res.json();
          const serverProds: Product[] = Array.isArray(payload)
            ? payload
            : Array.isArray(payload?.items)
              ? payload.items
              : [];
          if (active && serverProds.length > 0) {
            setProducts(serverProds);
            try {
              localStorage.setItem(CACHE_KEY, JSON.stringify(serverProds));
              localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
            } catch {}
          }
        }
      } catch {
        // Offline fallback: populate lightweight staples if cache is empty
        if (active) {
          setProducts((prev) => (prev.length > 0 ? prev : FALLBACK_PRODUCTS));
        }
      } finally {
        if (active) {
          setIsLoadingCatalog(false);
          setProducts((prev) => (prev.length > 0 ? prev : FALLBACK_PRODUCTS));
        }
      }
    };

    // Always hydrate in background; if cache is stale or empty, fetch right away
    let shouldFetch = true;
    try {
      const ts = Number(localStorage.getItem(CACHE_TS_KEY) || 0);
      if (ts && Date.now() - ts < CACHE_TTL_MS && products.length > 20) {
        shouldFetch = true; // Still refresh silently in background without flicker
      }
    } catch {}

    if (shouldFetch) {
      loadCatalog();
    }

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
            const merged = [...newProducts, ...prev.filter((p) => !newIds.has(p.id))];
            try {
              localStorage.setItem(CACHE_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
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
