import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Search, AlertCircle } from 'lucide-react';
import { Product, StoreId, BasketItem, UserProfile } from '../types';
import {
  analyzePriceTiming,
  getTrackedStapleIds,
  toggleTrackStaple,
} from '../lib/priceTiming';
<<<<<<< HEAD
import { StapleTimingSection } from './StapleTimingSection';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../lib/retailerTokens';
import { StoreBrandLogo } from './ui/StoreBrandLogo';
import { ProductPackshot } from './ui/ProductPackshot';

const AGE_RESTRICTED_REGEX = /\b(alcohol|liquor|beer|lager|cider|wine|whisky|whiskey|vodka|gin|brandy|rum|tequila|champagne|savanna|hunters|castle|black label|heineken|tobacco|cigarette|vape|nicotine)\b/i;
export function isAgeRestrictedProduct(name: string, category?: string): boolean {
  return AGE_RESTRICTED_REGEX.test([name, category].filter(Boolean).join(" "));
}
=======
>>>>>>> d07eb7851930b91a0150e7a5aec707bf2ea35787
import {
  getSavedOrFallbackCoordinates,
  subscribeToLocationUpdates,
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
    return subscribeToLocationUpdates((nextCoords) => {
      setUserCoords(nextCoords);
    });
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

  const handleToggleTrack = useCallback((productId: string) => {
    toggleTrackStaple(productId);
    setTrackedIds(getTrackedStapleIds());
  }, []);

  const timingAnalyses = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzePriceTiming>>();
    products.forEach((p) => {
      map.set(p.id, analyzePriceTiming(p));
    });
    return map;
  }, [products]);

  const filterCounts = useMemo(() => {
    let specials = 0;
    let multibuys = 0;
    let drops = 0;

    products.forEach((p) => {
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

    return { specials, multibuys, drops, tracked: trackedIds.length };
  }, [products, timingAnalyses, trackedIds]);

  const activeAisles = useMemo(() => {
    const productCategories = new Set(products.map((p) => normalizeCategory(p.category)));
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
          const norm = normalizeCategory(p.category);
          if (norm !== selectedCategoryFilter && p.category !== selectedCategoryFilter) return false;
        }
        if (selectedStoreFilter !== 'all') {
          if (!p.prices.some((pr) => pr.storeId === selectedStoreFilter && pr.inStock && pr.price > 0)) {
            return false;
          }
        }
        if (activePromoFilter === 'specials') {
          if (!p.prices.some((pr) => pr.inStock && pr.onSpecial)) return false;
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
            <option value="name">Sort: Name (A–Z)</option>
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
<<<<<<< HEAD
                className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3 flex flex-col justify-between hover:border-slate-300 transition-colors group relative min-w-0"
                id={`product-card-${product.id}`}
              >
                <div>
                  {/* 1. Compact Product Image Container */}
                  <div
                    onClick={() => openInspectProduct(product)}
                    className="relative h-36 sm:h-40 w-full rounded-lg bg-slate-50 p-2.5 mb-2 flex items-center justify-center cursor-pointer transition-colors group-hover:bg-slate-100/70 overflow-hidden"
                  >
                    {promoBadgeText ? (
                      <span className="absolute top-2 left-2 z-10 text-[10px] font-sans font-semibold whitespace-nowrap px-2 py-0.5 rounded-md bg-slate-900/90 text-white border border-slate-800/80">
                        {promoBadgeText}
                      </span>
                    ) : timing?.status === 'buy' ? (
                      <span className="absolute top-2 left-2 z-10 text-[10px] font-sans font-semibold whitespace-nowrap px-2 py-0.5 rounded-md bg-emerald-700 text-white">
                        Lowest 30d
                      </span>
                    ) : null}

                    {/* Frosted Circular Watchlist Toggle (32px visual pill with 44px touch target) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTrackStaple(product.id);
                        setTrackedIds(getTrackedStapleIds());
                      }}
                      className={`absolute top-1.5 right-1.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition-colors active:scale-95 z-10 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 ${
                        trackedIds.includes(product.id)
                          ? 'bg-slate-950/90 backdrop-blur-sm text-[#FFE600] border-slate-950'
                          : 'bg-white/90 backdrop-blur-sm hover:bg-white text-slate-600 hover:text-slate-950 border-slate-200/80 shadow-2xs'
                      }`}
                      title={
                        trackedIds.includes(product.id)
                          ? 'Saved to tracked staples'
                          : 'Track staple for price drops'
                      }
                      aria-label={trackedIds.includes(product.id) ? 'Untrack staple' : 'Track staple'}
                    >
                      {trackedIds.includes(product.id) ? (
                        <BookmarkCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FFE600]" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      )}
                    </button>

                    <img
                      src={product.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300'}
                      alt={product.name}
                      className="w-full h-full object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-[1.03]"
                      loading="lazy"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = `https://placehold.co/200x200?text=${encodeURIComponent(
                          product.name.charAt(0)
                        )}`;
                      }}
                    />
                  </div>

                  {/* 2. Product Name & Muted Category + Pack Size Metadata */}
                  <div className="mb-1.5">
                    <span className="text-[11px] font-sans font-medium text-slate-500 block truncate mb-0.5">
                      {product.category}
                      {product.unit ? ` · ${product.unit}` : ''}
                    </span>
                    <h4
                      onClick={() => openInspectProduct(product)}
                      className="font-semibold text-slate-900 text-xs sm:text-[13.5px] leading-snug line-clamp-2 min-h-[2.2rem] hover:text-slate-950 cursor-pointer font-sans"
                    >
                      {product.name}
                    </h4>
                  </div>

                  {/* 3. Lowest Price + Scoped Store Badge */}
                  <div className="pt-1.5 border-t border-slate-100 mb-2 space-y-1">
                    <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base sm:text-lg font-extrabold text-slate-950 font-sans tracking-tight tabular-nums">
                          R{cheapest ? cheapest.price.toFixed(2) : '--'}
                        </span>
                        {strikethroughPrice && strikethroughPrice > (cheapest?.price || 0) && (
                          <span className="text-[11px] text-slate-400 line-through font-medium tabular-nums">
                            R{strikethroughPrice.toFixed(2)}
                          </span>
                        )}
                      </div>

                      {bestRetailer && (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md font-sans tracking-tight ${bestRetailer.badgeBg} ${bestRetailer.badgeText}`}
                        >
                          {bestRetailer.shortName}
                        </span>
                      )}
                    </div>

                    {/* Unit Price + Secondary Comparison Count */}
                    <div className="flex items-center justify-between gap-1 text-[11px] font-sans">
                      <button
                        type="button"
                        onClick={() => openInspectProduct(product)}
                        className="text-emerald-700 font-semibold whitespace-nowrap hover:underline cursor-pointer text-left"
                        title="Compare prices across supermarkets"
                      >
                        <span className="sm:hidden">
                          {sortedPrices.length} {sortedPrices.length === 1 ? 'store' : 'stores'}
                        </span>
                        <span className="hidden sm:inline">
                          Compare {sortedPrices.length} {sortedPrices.length === 1 ? 'store' : 'stores'}
                        </span>
                      </button>

                      {matchesUserCard && bestRetailer ? (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shrink-0"
                          title={`Matches your ${bestRetailer.loyaltyProgram} card`}
                        >
                          <CreditCard className="w-2.5 h-2.5" />
                          <span>Card</span>
                        </span>
                      ) : secondCheapest ? (
                        <span className="text-slate-400 shrink-0 tabular-nums">
                          next +R{(secondCheapest.price - (cheapest?.price || 0)).toFixed(2)}
                        </span>
                      ) : unitPriceInfo ? (
                        <span className="text-slate-400 shrink-0 tabular-nums">
                          {unitPriceInfo.formatted}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* 4. Single Clear Add / Quantity Stepper */}
                <div className="pt-1.5 border-t border-slate-100">
                  {basketQty > 0 ? (
                    <div className="w-full flex items-center justify-between bg-slate-950 text-white rounded-xl p-0.5 min-h-[40px] sm:min-h-[42px]">
                      <button
                        type="button"
                        onClick={() => {
                          if (basketQty <= 1) {
                            removeFromBasket?.(product.id);
                          } else {
                            updateQuantity(product.id, -1);
                          }
                        }}
                        className="w-9 h-9 rounded-lg hover:bg-slate-800 active:scale-95 flex items-center justify-center text-[#FFE600] transition-all cursor-pointer"
                        aria-label={basketQty <= 1 ? `Remove ${product.name} from basket` : `Decrease quantity of ${product.name}`}
                      >
                        {basketQty <= 1 ? (
                          <Trash2 className="w-4 h-4 text-red-400" />
                        ) : (
                          <Minus className="w-4 h-4 stroke-[2.5]" />
                        )}
                      </button>
                      <span className="font-sans font-bold text-sm text-white px-2 tabular-nums">
                        {basketQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(product.id, 1)}
                        className="w-9 h-9 rounded-lg hover:bg-slate-800 active:scale-95 flex items-center justify-center text-[#FFE600] transition-all cursor-pointer"
                        aria-label={`Increase quantity of ${product.name}`}
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addToBasket(product.id)}
                      className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 font-sans border border-amber-300/80"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              </article>
=======
                product={product}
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
>>>>>>> d07eb7851930b91a0150e7a5aec707bf2ea35787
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

<<<<<<< HEAD
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="bg-white rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 pb-safe max-w-xl w-full max-h-[90dvh] overflow-y-auto shadow-xl relative z-10 border border-slate-200 space-y-5 font-sans"
            >
              {/* Mobile drag handle indicator */}
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-2" />

              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={inspectProduct.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=120'}
                    alt={inspectProduct.name}
                    className="w-14 h-14 rounded-lg object-contain bg-slate-50 p-2 border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-slate-500 block font-sans">
                      {inspectProduct.category} · {inspectProduct.unit}
                    </span>
                    <h3 className="text-base font-bold text-slate-950 leading-tight font-sans">
                      {inspectProduct.name}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openInspectProduct(null)}
                  className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-500 hover:text-slate-950 transition-all cursor-pointer shrink-0"
                  aria-label="Close comparison sheet"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Best Time to Buy Breakdown */}
              {(() => {
                const analysis = timingAnalyses.get(inspectProduct.id) || analyzePriceTiming(inspectProduct);
                const isTracked = trackedIds.includes(inspectProduct.id);
                return (
                  <StapleTimingSection
                    product={inspectProduct}
                    analysis={analysis}
                    isTracked={isTracked}
                    onToggleTrack={(prodId) => {
                      toggleTrackStaple(prodId);
                      setTrackedIds(getTrackedStapleIds());
                    }}
                  />
                );
              })()}

              {/* 7-Store Comparison Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold text-slate-800 font-sans tracking-tight">
                    Price Comparison Across 7 Stores
                  </h5>
                  {onOpenNearbyStores && (
                    <button
                      type="button"
                      onClick={() => onOpenNearbyStores()}
                      className="text-[11px] font-sans font-medium text-slate-600 hover:text-black flex items-center gap-1 cursor-pointer underline"
                    >
                      <Navigation className="w-3 h-3 text-slate-500" />
                      <span>Nearby Branches</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1.5 font-sans">
                  {(() => {
                    const sorted = [...inspectProduct.prices].sort((a, b) => a.price - b.price);
                    const lowestPrice = sorted[0]?.price || 0;

                    return sorted.map((pr, idx) => {
                      const retailer = RETAILER_THEMES[pr.storeId];
                      const isLowest = idx === 0;
                      const diffFromLowest = pr.price - lowestPrice;
                      const diffPercent = lowestPrice > 0 ? (diffFromLowest / lowestPrice) * 100 : 0;
                      const storeDeepLink = retailer?.appDeepLinkPrefix
                        ? `${retailer.appDeepLinkPrefix}${encodeURIComponent(inspectProduct.name)}`
                        : null;
                      const nearestBranch = getNearestBranchForStore(userCoords, pr.storeId);
                      const hasCard = hasLoyaltyCardForStore(pr.storeId);

                      return (
                        <div
                          key={pr.storeId}
                          className={`p-3 rounded-lg flex items-center justify-between border transition-all ${
                            isLowest
                              ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300/30'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-sans font-bold shrink-0 ${
                                isLowest ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <StoreBrandLogo storeId={pr.storeId} size="sm" />
                                <span className="text-xs font-bold text-slate-950 font-sans">
                                  {retailer?.name || pr.storeId}
                                </span>
                                {retailer && (
                                  <span
                                    className={`text-[9px] px-1.5 py-0.5 rounded font-sans font-bold ${retailer.badgeBg} ${retailer.badgeText}`}
                                  >
                                    {retailer.loyaltyProgram}
                                  </span>
                                )}
                                {hasCard && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                    Active Card
                                  </span>
                                )}
                              </div>
                              {pr.onSpecial && (
                                <span className="text-[10.5px] font-bold text-amber-700 font-sans flex items-center gap-1 mt-0.5">
                                  <Tag className="w-3 h-3" />
                                  {pr.specialDetail || 'Special Deal'}
                                </span>
                              )}
                              {nearestBranch && (
                                <span className="text-[10px] text-slate-500 font-sans flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{nearestBranch.distanceFormatted}</span>
                                  <span className="text-slate-400 truncate">â€¢ {nearestBranch.mallOrCenter}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right flex items-center gap-3 shrink-0">
                            <div>
                              <span
                                className={`text-sm font-black font-sans tabular-nums ${
                                  isLowest ? 'text-emerald-700' : 'text-slate-950'
                                }`}
                              >
                                R{pr.price.toFixed(2)}
                              </span>
                              {isLowest ? (
                                <span className="block text-[9.5px] font-bold text-emerald-700 uppercase font-sans">
                                  Cheapest
                                </span>
                              ) : (
                                <span className="block text-[9.5px] font-sans text-slate-400 tabular-nums">
                                  +{diffPercent.toFixed(1)}% (+R{diffFromLowest.toFixed(2)})
                                </span>
                              )}
                            </div>

                            {storeDeepLink && (
                              <a
                                href={storeDeepLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 text-slate-400 hover:text-slate-950 hover:bg-slate-100 rounded cursor-pointer transition-colors"
                                title={`Open on ${retailer?.name || pr.storeId}`}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              <div>
                <PriceHistoryChart product={inspectProduct} />
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-3 font-sans">
                <button
                  type="button"
                  onClick={() => {
                    addToBasket(inspectProduct.id);
                    openInspectProduct(null);
                  }}
                  className="w-full min-h-[44px] py-3 rounded-lg bg-[#FFE600] hover:bg-yellow-400 text-slate-950 font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-2 border border-yellow-400 shadow-xs"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Add {inspectProduct.name} to Basket</span>
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      const prodToReport = inspectProduct;
                      openInspectProduct(null);
                      onReportDiscrepancy?.(prodToReport);
                    }}
                    className="text-[11px] text-slate-400 hover:text-slate-700 underline underline-offset-2 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Price discrepancy? Report to community</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}





=======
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
>>>>>>> d07eb7851930b91a0150e7a5aec707bf2ea35787
