import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Search, AlertCircle } from 'lucide-react';
import { Product, StoreId, BasketItem, UserProfile } from '../types';
import {
  analyzePriceTiming,
  getTrackedStapleIds,
  toggleTrackStaple,
} from '../lib/priceTiming';
import { StapleTimingSection } from './StapleTimingSection';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../lib/retailerTokens';
import { StoreBrandLogo } from './ui/StoreBrandLogo';
import { ProductPackshot } from './ui/ProductPackshot';

const AGE_RESTRICTED_REGEX = /\b(alcohol|liquor|beer|lager|cider|wine|whisky|whiskey|vodka|gin|brandy|rum|tequila|champagne|savanna|hunters|castle|black label|heineken|tobacco|cigarette|vape|nicotine)\b/i;
export function isAgeRestrictedProduct(name: string, category?: string): boolean {
  return AGE_RESTRICTED_REGEX.test([name, category].filter(Boolean).join(" "));
}
import {
  getSavedOrFallbackCoordinates,
  subscribeToLocationUpdates,
  subscribeToBranchUpdates,
  UserCoordinates,
} from '../lib/locationService';
import {
  SUPERMARKET_AISLES,
  getShortDealBadge,
  normalizeCategory,
  isProductAgeRestricted,
  matchesDietary,
  type Aisle,
  type PromoFilter,
  type DietaryFilter,
  type CatalogSortOption,
} from '../features/catalog/catalogUtils';
import { AisleStrip } from '../features/catalog/AisleStrip';
import { CatalogFilterBar } from '../features/catalog/CatalogFilterBar';
import { CatalogSkeletonGrid } from '../features/catalog/CatalogSkeletonGrid';
import { ProductCard } from '../features/catalog/ProductCard';
import { ProductCompareModal } from '../features/catalog/ProductCompareModal';
import { AgeGateModal } from '../features/catalog/AgeGateModal';

// Re-export helpers to preserve existing import contracts
export { SUPERMARKET_AISLES, getShortDealBadge, normalizeCategory };
export type { Aisle };

interface ProductCatalogProps {
  products: Product[];
  basket: BasketItem[];
  addToBasket: (productId: string) => void;
  updateQuantity: (productId: string, delta: number) => void;
  removeFromBasket?: (productId: string) => void;
  onSearchRealTime: (query: string) => Promise<void>;
  isLoadingCatalog?: boolean;
  isSearchingRealTime: boolean;
  searchError: string | null;
  externalSearchTerm?: string;
  onClearSearch?: () => void;
  selectedStoreFilter?: StoreId | 'all';
  onSelectStoreFilter?: (store: StoreId | 'all') => void;
  selectedCategoryFilter?: string;
  onSelectCategoryFilter?: (cat: string) => void;
  onOpenCart?: () => void;
  onReportDiscrepancy?: (product: Product) => void;
  onOpenNearbyStores?: () => void;
  loyaltyCards?: UserProfile['loyaltyCards'];
  initialInspectProductId?: string | null;
  onInspectProductChange?: (productId: string | null) => void;
}

const PAGE_SIZE = 24;

export default function ProductCatalog({
  products,
  basket,
  addToBasket,
  updateQuantity,
  removeFromBasket,
  isLoadingCatalog = false,
  isSearchingRealTime,
  searchError,
  externalSearchTerm = '',
  onClearSearch,
  selectedStoreFilter = 'all',
  onSelectStoreFilter,
  selectedCategoryFilter = 'All',
  onSelectCategoryFilter,
  onReportDiscrepancy,
  onOpenNearbyStores,
  loyaltyCards,
  initialInspectProductId,
  onInspectProductChange,
}: ProductCatalogProps) {
  const [internalSearch, setInternalSearch] = useState('');
  const [sortBy, setSortBy] = useState<CatalogSortOption>('popular');
  const [activePromoFilter, setActivePromoFilter] = useState<PromoFilter>('all');
  const [activeDietaryFilters, setActiveDietaryFilters] = useState<DietaryFilter[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [trackedIds, setTrackedIds] = useState<string[]>(() => getTrackedStapleIds());
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [ageVerified, setAgeVerified] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('chuse_age_18_verified') === 'true';
    } catch {
      return false;
    }
  });
  const [pendingAgeProduct, setPendingAgeProduct] = useState<Product | null>(null);
  const [userCoords, setUserCoords] = useState<UserCoordinates>(() =>
    getSavedOrFallbackCoordinates()
  );

  useEffect(() => {
    const unsubLoc = subscribeToLocationUpdates((nextCoords) => {
      setUserCoords(nextCoords);
    });
    const unsubBranches = subscribeToBranchUpdates(() => {
      setUserCoords((prev) => ({ ...prev }));
    });
    return () => {
      unsubLoc();
      unsubBranches();
    };
  }, []);

  const openInspectProduct = useCallback(
    (product: Product | null) => {
      setInspectProduct(product);
      onInspectProductChange?.(product ? product.id : null);
    },
    [onInspectProductChange]
  );

  useEffect(() => {
    if (!initialInspectProductId) return;
    const found = products.find((p) => p.id === initialInspectProductId);
    if (found && inspectProduct?.id !== found.id) {
      setInspectProduct(found);
    }
  }, [initialInspectProductId, products]);

  useEffect(() => {
    const handleTrackedUpdated = () => setTrackedIds(getTrackedStapleIds());
    window.addEventListener('chuse_tracked_staples_updated', handleTrackedUpdated);
    window.addEventListener('storage', handleTrackedUpdated);
    return () => {
      window.removeEventListener('chuse_tracked_staples_updated', handleTrackedUpdated);
      window.removeEventListener('storage', handleTrackedUpdated);
    };
  }, []);

  const activeSearch = externalSearchTerm || internalSearch;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    activeSearch,
    selectedCategoryFilter,
    selectedStoreFilter,
    activePromoFilter,
    activeDietaryFilters,
    sortBy,
  ]);

  const handleSafeAddToBasket = useCallback(
    (product: Product) => {
      if (isProductAgeRestricted(product) && !ageVerified) {
        setPendingAgeProduct(product);
        return;
      }
      addToBasket(product.id);
    },
    [ageVerified, addToBasket]
  );

  const toggleDietaryFilter = useCallback((tag: DietaryFilter) => {
    setActiveDietaryFilters((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const hasLoyaltyCardForStore = useCallback(
    (storeId?: StoreId): boolean => {
      if (!storeId || !loyaltyCards) return false;
      return Boolean((loyaltyCards as Record<string, boolean>)[storeId]);
    },
    [loyaltyCards]
  );

  const handleToggleTrack = useCallback(
    (productId: string) => {
      const product = products.find((p) => p.id === productId);
      const validPrices = product?.prices.filter((pr) => pr.inStock && pr.price > 0) || [];
      const lowestPrice =
        validPrices.length > 0 ? Math.min(...validPrices.map((pr) => pr.price)) : undefined;
      toggleTrackStaple(
        productId,
        product ? { name: product.name, currentPrice: lowestPrice } : undefined
      );
      setTrackedIds(getTrackedStapleIds());
    },
    [products]
  );

  const timingAnalyses = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzePriceTiming>>();
    products.forEach((p) => {
      map.set(p.id, analyzePriceTiming(p));
    });
    return map;
  }, [products]);

  const filterCounts = useMemo(() => {
    let compared = 0;
    let specials = 0;
    let multibuys = 0;
    let drops = 0;

    products.forEach((p) => {
      if (p.prices.filter((pr) => pr.inStock && pr.price > 0).length >= 2) compared++;
      if (p.prices.some((pr) => pr.inStock && pr.onSpecial)) specials++;
      if (
        p.prices.some(
          (pr) => pr.inStock && pr.specialDetail && /buy\s*\d|for\s*r/i.test(pr.specialDetail)
        )
      ) {
        multibuys++;
      }
      if (timingAnalyses.get(p.id)?.status === 'buy') drops++;
    });

    return { compared, specials, multibuys, drops, tracked: trackedIds.length };
  }, [products, timingAnalyses, trackedIds]);

  const activeAisles = useMemo(() => {
    const productCategories = new Set(products.map((p) => normalizeCategory(p.category, p.name)));
    return SUPERMARKET_AISLES.filter(
      (aisle) => aisle.id === 'All' || productCategories.has(aisle.id)
    );
  }, [products]);

  const basketQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    basket.forEach((item) => map.set(item.productId, item.quantity));
    return map;
  }, [basket]);

  const processedProducts = useMemo(() => {
    const query = activeSearch.toLowerCase().trim();
    const searchTokens = query.split(/\s+/).filter(Boolean);

    return products
      .filter((p) => {
        if (searchTokens.length > 0) {
          const searchableText = `${p.name} ${p.category} ${p.unit || ''} ${p.barcode || ''}`.toLowerCase();
          if (!searchTokens.every((token) => searchableText.includes(token))) return false;
        }
        if (selectedCategoryFilter !== 'All') {
          const norm = normalizeCategory(p.category, p.name);
          if (norm !== selectedCategoryFilter && p.category !== selectedCategoryFilter) return false;
        }
        if (selectedStoreFilter !== 'all') {
          if (!p.prices.some((pr) => pr.storeId === selectedStoreFilter && pr.inStock && pr.price > 0)) {
            return false;
          }
        }
        if (activePromoFilter === 'compared') {
          if (p.prices.filter((pr) => pr.inStock && pr.price > 0).length < 2) return false;
        } else if (activePromoFilter === 'specials') {
          if (
            !p.prices.some(
              (pr) =>
                pr.inStock &&
                pr.onSpecial &&
                (selectedStoreFilter === 'all' || pr.storeId === selectedStoreFilter)
            )
          )
            return false;
        } else if (activePromoFilter === 'multibuys') {
          if (
            !p.prices.some(
              (pr) => pr.inStock && pr.specialDetail && /buy\s*\d|for\s*r/i.test(pr.specialDetail)
            )
          ) {
            return false;
          }
        } else if (activePromoFilter === 'drops') {
          if (timingAnalyses.get(p.id)?.status !== 'buy') return false;
        } else if (activePromoFilter === 'tracked') {
          if (!trackedIds.includes(p.id)) return false;
        }
        if (activeDietaryFilters.length > 0) {
          if (!activeDietaryFilters.every((tag) => matchesDietary(p, tag))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'bestTimeToBuy') {
          const tA = timingAnalyses.get(a.id);
          const tB = timingAnalyses.get(b.id);
          const priority: Record<string, number> = { buy: 3, fair: 2, wait: 1 };
          const pA = priority[tA?.status || 'fair'] || 0;
          const pB = priority[tB?.status || 'fair'] || 0;
          if (pA !== pB) return pB - pA;
          return (tA?.diffFromAvgPercent || 0) - (tB?.diffFromAvgPercent || 0);
        }
        const getMinPrice = (prod: Product) => {
          const valid = prod.prices.filter((pr) => pr.inStock && pr.price > 0).map((pr) => pr.price);
          return valid.length > 0 ? Math.min(...valid) : 999999;
        };
        const getMaxSavings = (prod: Product) => {
          const valid = prod.prices.filter((pr) => pr.inStock && pr.price > 0).map((pr) => pr.price);
          return valid.length < 2 ? 0 : Math.max(...valid) - Math.min(...valid);
        };
        if (sortBy === 'lowestPrice') return getMinPrice(a) - getMinPrice(b);
        if (sortBy === 'biggestSavings') return getMaxSavings(b) - getMaxSavings(a);
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        const countA = a.prices.filter((pr) => pr.inStock && pr.price > 0).length;
        const countB = b.prices.filter((pr) => pr.inStock && pr.price > 0).length;
        if (countB !== countA) return countB - countA;
        if (a.isPopular && !b.isPopular) return -1;
        if (!a.isPopular && b.isPopular) return 1;
        return 0;
      });
  }, [
    products,
    activeSearch,
    selectedCategoryFilter,
    selectedStoreFilter,
    sortBy,
    activePromoFilter,
    activeDietaryFilters,
    timingAnalyses,
    trackedIds,
  ]);

  const displayedProducts = useMemo(
    () => processedProducts.slice(0, visibleCount),
    [processedProducts, visibleCount]
  );

  const resetAllFilters = useCallback(() => {
    onClearSearch?.();
    setInternalSearch('');
    onSelectCategoryFilter?.('All');
    onSelectStoreFilter?.('all');
    setActivePromoFilter('all');
    setActiveDietaryFilters([]);
  }, [onClearSearch, onSelectCategoryFilter, onSelectStoreFilter]);

  const showSkeletons = isSearchingRealTime || (isLoadingCatalog && products.length === 0);

  return (
    <div id="product-catalog-view" className="space-y-2.5">
      <AisleStrip
        aisles={activeAisles}
        selectedCategory={selectedCategoryFilter}
        onSelectCategory={(id) => onSelectCategoryFilter?.(id)}
      />

      <CatalogFilterBar
        totalProducts={products.length}
        filterCounts={filterCounts}
        activePromoFilter={activePromoFilter}
        onChangePromoFilter={setActivePromoFilter}
        activeDietaryFilters={activeDietaryFilters}
        onToggleDietary={toggleDietaryFilter}
        activeSearch={activeSearch}
        selectedStoreFilter={selectedStoreFilter}
        selectedCategoryFilter={selectedCategoryFilter}
        onClearSearch={() => {
          onClearSearch?.();
          setInternalSearch('');
        }}
        onClearStore={() => onSelectStoreFilter?.('all')}
        onClearCategory={() => onSelectCategoryFilter?.('All')}
        onResetAll={resetAllFilters}
      />

      {searchError && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-2 font-semibold">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{searchError}</span>
        </div>
      )}

      {/* Heading + Inline Sort Row */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)] font-sans w-full max-w-full">
        <div className="flex items-baseline gap-2 min-w-0" aria-live="polite">
          <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] font-sans tracking-tight truncate">
            {selectedCategoryFilter === 'All' ? 'All groceries' : selectedCategoryFilter}
          </h3>
          <span className="text-xs font-medium text-[var(--text-secondary)] font-sans tabular-nums shrink-0">
            {processedProducts.length} {processedProducts.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
            className="h-9 px-2.5 py-0 leading-9 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-slate-900 cursor-pointer font-sans"
            aria-label="Sort products"
          >
            <option value="popular">Sort: Most Popular</option>
            <option value="bestTimeToBuy">Sort: Best Time to Buy</option>
            <option value="lowestPrice">Sort: Lowest Price Today</option>
            <option value="biggestSavings">Sort: Biggest Savings</option>
            <option value="name">Sort: Name (Aâ€“Z)</option>
          </select>
        </div>
      </div>

      {/* Grid or Layout-Matched Skeletons */}
      {showSkeletons ? (
        <CatalogSkeletonGrid count={8} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {displayedProducts.map((product) => {
            const validPrices = product.prices.filter((pr) => pr.inStock && pr.price > 0);
            const cheapest = [...validPrices].sort((a, b) => a.price - b.price)[0];
            return (
              <ProductCard
                key={product.id}
                product={product}
                selectedStoreId={selectedStoreFilter}
                basketQty={basketQtyMap.get(product.id) || 0}
                isTracked={trackedIds.includes(product.id)}
                matchesUserCard={hasLoyaltyCardForStore(cheapest?.storeId)}
                timing={timingAnalyses.get(product.id)}
                onInspect={openInspectProduct}
                onToggleTrack={handleToggleTrack}
                onAdd={handleSafeAddToBasket}
                onUpdateQuantity={updateQuantity}
                onRemove={removeFromBasket}
              />
            );
          })}

          {processedProducts.length === 0 && (
            <div className="col-span-full py-16 text-center bg-[var(--surface-elevated)] rounded-xl border border-[var(--border-subtle)] p-8 space-y-3 shadow-2xs">
              <div className="w-12 h-12 rounded-full bg-[var(--surface-muted)] flex items-center justify-center text-[var(--text-secondary)] mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-[var(--text-primary)] text-base font-sans">
                {activeSearch
                  ? `No products found matching "${activeSearch}"`
                  : 'No products match your selected filters'}
              </h4>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto font-sans">
                Try clearing a filter or searching for staples like Clover milk, Albany bread,
                Sunfoil oil, or large eggs.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="ux-btn-primary mt-2 px-5 py-2.5 text-xs font-sans cursor-pointer"
              >
                View all products
              </button>
            </div>
          )}
        </div>
      )}

      {/* Load More Pagination (Samsung UX26 Inverting Outlined Pill) */}
      {!showSkeletons && processedProducts.length > visibleCount && (
        <div className="flex flex-col items-center gap-2 pt-5">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="ux-btn-outline min-h-[44px] px-7 py-2.5 text-xs cursor-pointer tabular-nums"
          >
            Load more products ({processedProducts.length - visibleCount} remaining)
          </button>
          <span className="text-[11px] text-[var(--text-secondary)] font-medium tabular-nums">
            Showing {displayedProducts.length} of {processedProducts.length} items
          </span>
        </div>
      )}

      <ProductCompareModal
        product={inspectProduct}
        onClose={() => openInspectProduct(null)}
        timing={inspectProduct ? timingAnalyses.get(inspectProduct.id) : undefined}
        isTracked={inspectProduct ? trackedIds.includes(inspectProduct.id) : false}
        onToggleTrack={handleToggleTrack}
        userCoords={userCoords}
        hasLoyaltyCardForStore={hasLoyaltyCardForStore}
        onAddToBasket={handleSafeAddToBasket}
        onReportDiscrepancy={onReportDiscrepancy}
        onOpenNearbyStores={onOpenNearbyStores}
      />

      <AgeGateModal
        product={pendingAgeProduct}
        onCancel={() => setPendingAgeProduct(null)}
        onConfirm={(prod) => {
          try {
            sessionStorage.setItem('chuse_age_18_verified', 'true');
          } catch {}
          setAgeVerified(true);
          addToBasket(prod.id);
          setPendingAgeProduct(null);
        }}
      />
    </div>
  );
}

