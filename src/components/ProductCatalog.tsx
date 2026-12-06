import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Product, StoreId, BasketItem, UserProfile } from '../types';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  X,
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Heart,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Tag,
  TrendingDown,
  Layers,
  Navigation,
  MapPin,
  Leaf,
  ShieldCheck,
  CheckCircle2,
  ShoppingBag,
  CreditCard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PriceHistoryChart } from './PriceHistoryChart';
import {
  analyzePriceTiming,
  getTrackedStapleIds,
  toggleTrackStaple
} from '../lib/priceTiming';
import { StapleTimingSection } from './StapleTimingSection';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../lib/retailerTokens';
import { StoreBrandLogo } from './ui/StoreBrandLogo';
import {
  getNearestBranchForStore,
  getSavedOrFallbackCoordinates,
  subscribeToLocationUpdates,
  UserCoordinates
} from '../lib/locationService';
import { Skeleton } from './ui/skeleton';

interface ProductCatalogProps {
  products: Product[];
  basket: BasketItem[];
  addToBasket: (productId: string) => void;
  updateQuantity: (productId: string, delta: number) => void;
  removeFromBasket?: (productId: string) => void;
  onSearchRealTime: (query: string) => Promise<void>;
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

// Canonical South African Supermarket Aisles
export interface Aisle {
  id: string;
  name: string;
  thumbnail: string;
}

export const SUPERMARKET_AISLES: Aisle[] = [
  { id: 'All', name: 'All Aisles', thumbnail: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Milk, Dairy & Eggs', name: 'Dairy', thumbnail: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Bakery & Bread', name: 'Bakery', thumbnail: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Pantry Staples', name: 'Pantry', thumbnail: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Breakfast & Cereals', name: 'Breakfast', thumbnail: 'https://images.unsplash.com/photo-1521483451569-e33803c0330c?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Fresh Produce', name: 'Produce', thumbnail: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Meat & Poultry', name: 'Meat', thumbnail: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Beverages', name: 'Drinks', thumbnail: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Snacks & Treats', name: 'Snacks', thumbnail: 'https://images.unsplash.com/photo-1582293041079-7814c2f12063?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Household & Cleaning', name: 'Home', thumbnail: 'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Personal Care', name: 'Personal', thumbnail: 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Baby Care', name: 'Baby', thumbnail: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Frozen', name: 'Frozen', thumbnail: 'https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Pet Care', name: 'Pets', thumbnail: 'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Liquor', name: 'Liquor 18+', thumbnail: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=240&h=240&fit=crop&auto=format&q=80' }
];

type PromoFilter = 'all' | 'specials' | 'multibuys' | 'drops' | 'tracked';
type DietaryFilter = 'Halaal' | 'Vegan' | 'Gluten-Free';

const PAGE_SIZE = 24;

export function getShortDealBadge(storeId?: string, specialDetail?: string): string {
  const detail = (specialDetail || '').toLowerCase();

  if (
    detail.includes('buy 2') ||
    detail.includes('buy 3') ||
    detail.includes('combo') ||
    detail.includes('any 2') ||
    detail.includes('any 3') ||
    detail.includes('for r') ||
    detail.includes('bulk')
  ) {
    return 'Combo Deal';
  }
  if (storeId === 'checkers' || detail.includes('xtra')) {
    return 'Xtra Savings';
  }
  if (storeId === 'pnp' || detail.includes('smart')) {
    return 'Smart Shopper';
  }
  if (storeId === 'woolworths' || detail.includes('wrewards')) {
    return 'W-Rewards';
  }
  if (storeId === 'spar' || detail.includes('spar')) {
    return 'SPAR Rewards';
  }
  if (storeId === 'shoprite') {
    return 'Xtra Savings';
  }
  return 'Combo Deal';
}

export function normalizeCategory(cat: string): string {
  const c = (cat || '').trim().toLowerCase();
  if (c.includes('liquor') || c.includes('wine') || c.includes('alcohol')) return 'Liquor';
  if (c.includes('pet')) return 'Pet Care';
  if (c.includes('frozen')) return 'Frozen';
  if (c.includes('dairy') || c.includes('milk') || c.includes('egg')) return 'Milk, Dairy & Eggs';
  if (c.includes('breakfast') || c.includes('cereal') || c.includes('oats')) return 'Breakfast & Cereals';
  if (c.includes('pantry') || c.includes('staple') || c.includes('cupboard') || c.includes('oil') || c.includes('flour') || c.includes('rice') || c.includes('sugar') || c.includes('maize') || c.includes('canned') || c.includes('condiment') || c === 'groceries') return 'Pantry Staples';
  if (c.includes('bakery') || c.includes('bread')) return 'Bakery & Bread';
  if (c.includes('meat') || c.includes('poultry') || c.includes('chicken') || c.includes('beef')) return 'Meat & Poultry';
  if (c.includes('produce') || c.includes('fruit') || c.includes('veg')) return 'Fresh Produce';
  if (c.includes('beverage') || c.includes('drink') || c.includes('tea') || c.includes('coffee') || c.includes('juice')) return 'Beverages';
  if (c.includes('snack') || c.includes('sweet') || c.includes('treat') || c.includes('biscuit') || c.includes('chocolate') || c.includes('chip') || c.includes('confectionery')) return 'Snacks & Treats';
  if (c.includes('household') || c.includes('cleaning') || c.includes('detergent') || c.includes('paper')) return 'Household & Cleaning';
  if (c.includes('baby')) return 'Baby Care';
  if (c.includes('personal') || c.includes('toilet') || c.includes('beauty') || c.includes('hygiene')) return 'Personal Care';
  return cat || 'Pantry Staples';
}

function isProductAgeRestrictedHelper(product: Product): boolean {
  const text = `${product.category} ${product.name}`.toLowerCase();
  if (/\b(ginger beer|root beer|non[- ]?alcoholic|alcohol[- ]?free|0\.0%|zero alcohol)\b/i.test(text)) {
    return false;
  }
  if (product.isAgeRestricted) return true;
  return /\b(liquor|beer|lager|cider|wine|gin|brandy|whisky|whiskey|vodka|champagne|mcc|liqueur|cognac|shiraz|pinotage|merlot|sauvignon|chardonnay|tequila|rum|spirit cooler)\b/i.test(text);
}

function matchesDietary(product: Product, tag: DietaryFilter): boolean {
  const text = `${product.name} ${product.category}`.toLowerCase();
  if (tag === 'Halaal') {
    return (
      !isProductAgeRestrictedHelper(product) &&
      !text.includes('pork') &&
      !text.includes('bacon') &&
      !text.includes('ham') &&
      !text.includes('wine') &&
      !text.includes('liquor')
    );
  }
  if (tag === 'Vegan') {
    return (
      !text.includes('milk') &&
      !text.includes('cheese') &&
      !text.includes('butter') &&
      !text.includes('dairy') &&
      !text.includes('meat') &&
      !text.includes('beef') &&
      !text.includes('chicken') &&
      !text.includes('egg') &&
      !text.includes('yogurt') &&
      !text.includes('yoghurt') &&
      !text.includes('bacon') &&
      !text.includes('polony') &&
      !text.includes('fish')
    );
  }
  if (tag === 'Gluten-Free') {
    return (
      !text.includes('bread') &&
      !text.includes('flour') &&
      !text.includes('wheat') &&
      !text.includes('cereal') &&
      !text.includes('biscuit') &&
      !text.includes('pasta') &&
      !text.includes('oats') &&
      !text.includes('cake')
    );
  }
  return true;
}

export default function ProductCatalog({
  products,
  basket,
  addToBasket,
  updateQuantity,
  removeFromBasket,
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
  onInspectProductChange
}: ProductCatalogProps) {
  const [internalSearch, setInternalSearch] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'bestTimeToBuy' | 'lowestPrice' | 'biggestSavings' | 'name'>('popular');
  const [activePromoFilter, setActivePromoFilter] = useState<PromoFilter>('all');
  const [activeDietaryFilters, setActiveDietaryFilters] = useState<DietaryFilter[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [trackedIds, setTrackedIds] = useState<string[]>(() => getTrackedStapleIds());
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [failedAisleThumbs, setFailedAisleThumbs] = useState<Record<string, boolean>>({});
  const [ageVerified, setAgeVerified] = useState<boolean>(() => {
    try { return sessionStorage.getItem('chuse_age_18_verified') === 'true'; } catch { return false; }
  });
  const [pendingAgeProduct, setPendingAgeProduct] = useState<Product | null>(null);

  const isProductAgeRestricted = isProductAgeRestrictedHelper;

  const handleSafeAddToBasket = (product: Product) => {
    if (isProductAgeRestricted(product) && !ageVerified) {
      setPendingAgeProduct(product);
      return;
    }
    addToBasket(product.id);
  };

  const [userCoords, setUserCoords] = useState<UserCoordinates>(() =>
    getSavedOrFallbackCoordinates()
  );
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeToLocationUpdates((nextCoords) => {
      setUserCoords(nextCoords);
    });
  }, []);

  const openInspectProduct = (product: Product | null) => {
    setInspectProduct(product);
    onInspectProductChange?.(product ? product.id : null);
  };

  // Sync deep-linked ?product=<id> modal state
  useEffect(() => {
    if (!initialInspectProductId) {
      return;
    }
    const found = products.find(p => p.id === initialInspectProductId);
    if (found && inspectProduct?.id !== found.id) {
      setInspectProduct(found);
    }
  }, [initialInspectProductId, products]);

  // Escape-to-close for Product Comparison Sheet and 18+ Age Gate Modal
  useEffect(() => {
    if (!inspectProduct && !pendingAgeProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingAgeProduct) {
          setPendingAgeProduct(null);
        } else if (inspectProduct) {
          openInspectProduct(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectProduct, pendingAgeProduct]);

  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoryScrollRef.current) {
      const scrollAmount = direction === 'left' ? -240 : 240;
      categoryScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Sync tracked staples across tabs
  useEffect(() => {
    const handleTrackedUpdated = () => {
      setTrackedIds(getTrackedStapleIds());
    };
    window.addEventListener('chuse_tracked_staples_updated', handleTrackedUpdated);
    window.addEventListener('storage', handleTrackedUpdated);
    return () => {
      window.removeEventListener('chuse_tracked_staples_updated', handleTrackedUpdated);
      window.removeEventListener('storage', handleTrackedUpdated);
    };
  }, []);

  const activeSearch = externalSearchTerm || internalSearch;

  // Reset pagination whenever filters/search/sort change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeSearch, selectedCategoryFilter, selectedStoreFilter, activePromoFilter, activeDietaryFilters, sortBy]);

  const toggleDietaryFilter = (tag: DietaryFilter) => {
    setActiveDietaryFilters(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const hasLoyaltyCardForStore = (storeId?: StoreId): boolean => {
    if (!storeId || !loyaltyCards) return false;
    return Boolean((loyaltyCards as Record<string, boolean>)[storeId]);
  };

  // Memoized 30-day Price Timing Analysis
  const timingAnalyses = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzePriceTiming>>();
    products.forEach(p => {
      map.set(p.id, analyzePriceTiming(p));
    });
    return map;
  }, [products]);

  const filterCounts = useMemo(() => {
    let specials = 0;
    let multibuys = 0;
    let drops = 0;

    products.forEach(p => {
      if (p.prices.some(pr => pr.inStock && pr.onSpecial)) specials++;
      if (p.prices.some(pr => pr.inStock && pr.specialDetail && /buy\s*\d|for\s*r/i.test(pr.specialDetail))) multibuys++;
      if (timingAnalyses.get(p.id)?.status === 'buy') drops++;
    });

    return { specials, multibuys, drops, tracked: trackedIds.length };
  }, [products, timingAnalyses, trackedIds]);

  const activeAisles = useMemo(() => {
    const productCategories = new Set(products.map(p => normalizeCategory(p.category)));
    return SUPERMARKET_AISLES.filter(aisle => aisle.id === 'All' || productCategories.has(aisle.id));
  }, [products]);

  const aisleThumbnails = useMemo(() => {
    const map: Record<string, string> = {};
    SUPERMARKET_AISLES.forEach(aisle => {
      map[aisle.id] = aisle.thumbnail;
    });
    return map;
  }, []);

  const getBasketQty = (productId: string) => {
    return basket.find(item => item.productId === productId)?.quantity || 0;
  };

  // Composable filtering and sorting
  const processedProducts = useMemo(() => {
    const query = activeSearch.toLowerCase().trim();
    const searchTokens = query.split(/\s+/).filter(Boolean);

    return products
      .filter(p => {
        if (searchTokens.length > 0) {
          const searchableText = `${p.name} ${p.category} ${p.unit || ''} ${p.barcode || ''}`.toLowerCase();
          if (!searchTokens.every(token => searchableText.includes(token))) return false;
        }

        if (selectedCategoryFilter !== 'All') {
          const norm = normalizeCategory(p.category);
          if (norm !== selectedCategoryFilter && p.category !== selectedCategoryFilter) return false;
        }

        if (selectedStoreFilter !== 'all') {
          if (!p.prices.some(pr => pr.storeId === selectedStoreFilter && pr.inStock && pr.price > 0)) return false;
        }

        if (activePromoFilter === 'specials') {
          if (!p.prices.some(pr => pr.inStock && pr.onSpecial)) return false;
        } else if (activePromoFilter === 'multibuys') {
          if (!p.prices.some(pr => pr.inStock && pr.specialDetail && /buy\s*\d|for\s*r/i.test(pr.specialDetail))) return false;
        } else if (activePromoFilter === 'drops') {
          if (timingAnalyses.get(p.id)?.status !== 'buy') return false;
        } else if (activePromoFilter === 'tracked') {
          if (!trackedIds.includes(p.id)) return false;
        }

        if (activeDietaryFilters.length > 0) {
          if (!activeDietaryFilters.every(tag => matchesDietary(p, tag))) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'bestTimeToBuy') {
          const tA = timingAnalyses.get(a.id);
          const tB = timingAnalyses.get(b.id);
          const statusPriority: Record<string, number> = { buy: 3, fair: 2, wait: 1 };
          const pA = statusPriority[tA?.status || 'fair'] || 0;
          const pB = statusPriority[tB?.status || 'fair'] || 0;
          if (pA !== pB) return pB - pA;
          return (tA?.diffFromAvgPercent || 0) - (tB?.diffFromAvgPercent || 0);
        }

        const getMinPrice = (prod: Product) => {
          const prices = prod.prices.filter(pr => pr.inStock && pr.price > 0).map(pr => pr.price);
          return prices.length > 0 ? Math.min(...prices) : 999999;
        };

        const getMaxSavings = (prod: Product) => {
          const prices = prod.prices.filter(pr => pr.inStock && pr.price > 0).map(pr => pr.price);
          if (prices.length < 2) return 0;
          return Math.max(...prices) - Math.min(...prices);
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
    trackedIds
  ]);

  const displayedProducts = useMemo(
    () => processedProducts.slice(0, visibleCount),
    [processedProducts, visibleCount]
  );

  const hasAnyActiveFilter = Boolean(
    activeSearch ||
      selectedCategoryFilter !== 'All' ||
      selectedStoreFilter !== 'all' ||
      activePromoFilter !== 'all' ||
      activeDietaryFilters.length > 0
  );

  const resetAllFilters = () => {
    onClearSearch?.();
    setInternalSearch('');
    onSelectCategoryFilter?.('All');
    onSelectStoreFilter?.('all');
    setActivePromoFilter('all');
    setActiveDietaryFilters([]);
  };

  return (
    <div id="product-catalog-view" className="space-y-2.5">
      {/* 1. Compact Visual "Shop by Aisle" Carousel */}
      <div className="relative flex items-center gap-1.5 w-full max-w-full">
        <button
          type="button"
          onClick={() => scrollCategories('left')}
          className="hidden md:flex shrink-0 w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 active:scale-95 items-center justify-center text-slate-600 hover:text-slate-950 transition-all cursor-pointer -mt-4"
          title="Scroll aisles left"
          aria-label="Scroll aisles left"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-0">
          <div
            ref={categoryScrollRef}
            className="flex items-start gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar py-0.5 pr-6 md:pr-0 scroll-smooth select-none w-full"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {activeAisles.map((aisle) => {
              const isSelected = selectedCategoryFilter === aisle.id;
              const thumbUrl = aisleThumbnails[aisle.id] || aisle.thumbnail;
              const isFailed = Boolean(failedAisleThumbs[aisle.id]);

              return (
                <button
                  key={aisle.id}
                  type="button"
                  onClick={() => onSelectCategoryFilter?.(aisle.id)}
                  className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer focus:outline-none active:scale-[0.97] transition-transform"
                >
                  <div
                    className={`w-16 h-16 md:w-[72px] md:h-[72px] rounded-xl overflow-hidden flex items-center justify-center transition-all relative ${
                      isSelected
                        ? 'ring-2 ring-slate-950 ring-offset-2 ring-offset-[#F8FAFC]'
                        : 'border border-slate-200 group-hover:border-slate-300'
                    } ${isFailed ? 'bg-slate-100' : 'bg-slate-100'}`}
                  >
                    {thumbUrl && !isFailed ? (
                      <img
                        src={thumbUrl}
                        alt={aisle.name}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                        loading="lazy" referrerPolicy="no-referrer"
                        onError={() => {
                          setFailedAisleThumbs(prev => ({ ...prev, [aisle.id]: true }));
                        }}
                      />
                    ) : (
                      <div className="w-full h-full bg-amber-50 flex items-center justify-center text-amber-700">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                    )}
                  </div>

                  <span
                    className={`text-[11px] sm:text-xs text-center leading-tight whitespace-nowrap transition-colors font-sans ${
                      isSelected
                        ? 'font-bold text-slate-950'
                        : 'font-medium text-slate-600 group-hover:text-slate-950'
                    }`}
                  >
                    {aisle.name}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="md:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-[#F8FAFC] to-transparent" />
        </div>

        <button
          type="button"
          onClick={() => scrollCategories('right')}
          className="hidden md:flex shrink-0 w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 active:scale-95 items-center justify-center text-slate-600 hover:text-slate-950 transition-all cursor-pointer -mt-4"
          title="Scroll aisles right"
          aria-label="Scroll aisles right"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Compact Promo + Dietary Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-xs font-sans w-full">
        <button
          type="button"
          onClick={() => setActivePromoFilter('all')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer border ${
            activePromoFilter === 'all'
              ? 'bg-slate-950 text-white border-slate-950'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          All items ({products.length})
        </button>

        <button
          type="button"
          onClick={() => setActivePromoFilter(activePromoFilter === 'specials' ? 'all' : 'specials')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border ${
            activePromoFilter === 'specials'
              ? 'bg-[#FFE600] text-slate-950 border-amber-300 font-bold'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          <Tag className="w-3.5 h-3.5 text-amber-600" />
          <span>Specials ({filterCounts.specials})</span>
        </button>

        <button
          type="button"
          onClick={() => setActivePromoFilter(activePromoFilter === 'multibuys' ? 'all' : 'multibuys')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border ${
            activePromoFilter === 'multibuys'
              ? 'bg-slate-950 text-[#FFE600] border-slate-950 font-bold'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>Multi-buys ({filterCounts.multibuys})</span>
        </button>

        <button
          type="button"
          onClick={() => setActivePromoFilter(activePromoFilter === 'drops' ? 'all' : 'drops')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border ${
            activePromoFilter === 'drops'
              ? 'bg-emerald-700 text-white border-emerald-700 font-bold'
              : 'bg-white text-emerald-800 border-slate-200 hover:border-emerald-300'
          }`}
        >
          <TrendingDown className="w-3.5 h-3.5" />
          <span>Price drops ({filterCounts.drops})</span>
        </button>

        <button
          type="button"
          onClick={() => setActivePromoFilter(activePromoFilter === 'tracked' ? 'all' : 'tracked')}
          className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border ${
            activePromoFilter === 'tracked'
              ? 'bg-slate-950 text-[#FFE600] border-slate-950 font-bold'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          <Bookmark
            className={`w-3.5 h-3.5 ${
              activePromoFilter === 'tracked' ? 'fill-[#FFE600] text-[#FFE600]' : 'text-slate-400'
            }`}
          />
          <span>Saved ({filterCounts.tracked})</span>
        </button>

        <span className="w-px h-4 bg-slate-200 mx-0.5 shrink-0" />

        {/* Composable Dietary Filters */}
        {(
          [
            { tag: 'Halaal' as DietaryFilter, icon: ShieldCheck, activeBg: 'bg-emerald-700 text-white border-emerald-700' },
            { tag: 'Vegan' as DietaryFilter, icon: Leaf, activeBg: 'bg-emerald-700 text-white border-emerald-700' },
            { tag: 'Gluten-Free' as DietaryFilter, icon: CheckCircle2, activeBg: 'bg-amber-700 text-white border-amber-700' }
          ]
        ).map(({ tag, icon: Icon, activeBg }) => {
          const isActive = activeDietaryFilters.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleDietaryFilter(tag)}
              aria-pressed={isActive}
              className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 border font-sans ${
                isActive
                  ? activeBg
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tag}</span>
            </button>
          );
        })}
      </div>

      {/* Active Removable Filter Pills */}
      {hasAnyActiveFilter && (
        <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-sans">
          {activeSearch && (
            <button
              type="button"
              onClick={() => {
                onClearSearch?.();
                setInternalSearch('');
              }}
              className="inline-flex items-center gap-1 bg-[#FFE600] text-slate-950 px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Search: "{activeSearch}"</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedStoreFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectStoreFilter?.('all')}
              className="inline-flex items-center gap-1 bg-slate-900 text-white px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Store: {RETAILER_THEMES[selectedStoreFilter]?.shortName || selectedStoreFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedCategoryFilter !== 'All' && (
            <button
              type="button"
              onClick={() => onSelectCategoryFilter?.('All')}
              className="inline-flex items-center gap-1 bg-slate-200 text-slate-900 px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>Aisle: {selectedCategoryFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {activePromoFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setActivePromoFilter('all')}
              className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-900 px-2.5 py-1 rounded-full font-bold cursor-pointer capitalize"
            >
              <span>Filter: {activePromoFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {activeDietaryFilters.map(tag => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleDietaryFilter(tag)}
              className="inline-flex items-center gap-1 bg-emerald-700 text-white px-2.5 py-1 rounded-full font-bold cursor-pointer"
            >
              <span>{tag}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-slate-500 hover:text-slate-950 underline font-semibold px-1.5 py-1 cursor-pointer"
          >
            Reset all
          </button>
        </div>
      )}

      {/* Search error callout if present */}
      {searchError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-2 font-semibold">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{searchError}</span>
        </div>
      )}

      {/* 3. Compact Heading + Inline Sort Row */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80 font-sans w-full max-w-full">
        <div className="flex items-baseline gap-2 min-w-0" aria-live="polite">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 font-sans tracking-tight truncate">
            {selectedCategoryFilter === 'All' ? 'All groceries' : selectedCategoryFilter}
          </h3>
          <span className="text-xs font-medium text-slate-500 font-sans tabular-nums shrink-0">
            {processedProducts.length} {processedProducts.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-9 px-2.5 py-0 leading-9 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900 cursor-pointer font-sans"
            aria-label="Sort products"
          >
            <option value="popular">Sort: Most Popular</option>
            <option value="bestTimeToBuy">Sort: Best Time to Buy</option>
            <option value="lowestPrice">Sort: Lowest Price Today</option>
            <option value="biggestSavings">Sort: Biggest Multi-Store Savings</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* 4. 2-Column Mobile / 4-Column Desktop Product Grid + Skeleton Loaders */}
      {isSearchingRealTime ? (
        <div
          className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3"
          aria-label="Loading products"
        >
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3 space-y-2"
            >
              <Skeleton className="h-36 sm:h-40 w-full rounded-lg bg-slate-200/70" />
              <Skeleton className="h-3 w-1/2 bg-slate-200/70" />
              <Skeleton className="h-4 w-full bg-slate-200/70" />
              <div className="flex items-center justify-between pt-1">
                <Skeleton className="h-5 w-20 bg-slate-200/70" />
                <Skeleton className="h-5 w-14 bg-slate-200/70" />
              </div>
              <Skeleton className="h-10 w-full rounded-xl bg-slate-200/70" />
            </div>
          ))}
        </div>
      ) : (<>
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {displayedProducts.map((product) => {
            const basketQty = getBasketQty(product.id);

            const validPrices = product.prices.filter(pr => pr.inStock && pr.price > 0);
            const sortedPrices = [...validPrices].sort((a, b) => a.price - b.price);
            const cheapest = sortedPrices[0];
            const secondCheapest = sortedPrices[1];
            const highest = sortedPrices[sortedPrices.length - 1];
            const bestRetailer = cheapest ? RETAILER_THEMES[cheapest.storeId] : null;
            const matchesUserCard = hasLoyaltyCardForStore(cheapest?.storeId);

            const unitPriceInfo = calculateNormalizedUnitPrice(cheapest?.price || 0, product.unit);

            const hasPromo = cheapest?.onSpecial || (highest && highest.price > cheapest.price * 1.08);
            const strikethroughPrice = cheapest?.onSpecial
              ? Math.round(cheapest.price * 1.18 * 100) / 100
              : highest && highest.price > cheapest.price * 1.05
              ? highest.price
              : null;

            const promoBadgeText = hasPromo ? getShortDealBadge(cheapest?.storeId, cheapest?.specialDetail) : '';
            const timing = timingAnalyses.get(product.id);

            return (
              <article
                key={product.id}
                className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3 flex flex-col justify-between hover:border-slate-300 transition-colors group relative min-w-0"
                id={`product-card-${product.id}`}
              >
                <div>
                  {/* 1. Compact Product Image Container */}
                  <div
                    onClick={() => openInspectProduct(product)}
                    className="relative h-36 sm:h-40 w-full rounded-lg bg-slate-50 p-2.5 mb-2 flex items-center justify-center cursor-pointer transition-colors group-hover:bg-slate-100/70 overflow-hidden"
                  >
                    <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5">
                      {isProductAgeRestricted(product) && (
                        <span
                          className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center"
                          title="Not for Persons Under the Age of 18"
                        >
                          <svg viewBox="0 0 32 32" className="w-7 h-7">
                            <circle cx="16" cy="16" r="13.5" fill="#ffffff" stroke="#b91c1c" strokeWidth="2.5" />
                            <text x="15.5" y="20.5" textAnchor="middle" fill="#1e3a8a" fontSize="13" fontWeight="900" fontFamily="sans-serif">18</text>
                            <line x1="6.5" y1="6.5" x2="25.5" y2="25.5" stroke="#b91c1c" strokeWidth="2.5" />
                          </svg>
                        </span>
                      )}
                      {promoBadgeText ? (
                        <span className="text-[10px] font-sans font-semibold whitespace-nowrap px-2 py-0.5 rounded-md bg-slate-900/90 text-white border border-slate-800/80">
                          {promoBadgeText}
                        </span>
                      ) : timing?.status === 'buy' ? (
                        <span className="text-[10px] font-sans font-semibold whitespace-nowrap px-2 py-0.5 rounded-md bg-emerald-700 text-white">
                          Lowest 30d
                        </span>
                      ) : null}
                    </div>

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
                        <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-red-500 fill-red-500" />
                      ) : (
                        <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      )}
                    </button>

                    <img
                      src={product.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300'}
                      alt={product.name}
                      className="w-full h-full object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-[1.03]"
                      loading="lazy" referrerPolicy="no-referrer"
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
                      onClick={() => handleSafeAddToBasket(product)}
                      className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 font-sans border border-amber-300/80"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}

          {/* Empty Search State */}
          {processedProducts.length === 0 && (
            <div className="col-span-full py-16 text-center bg-white rounded-xl border border-slate-200 p-8 space-y-3 shadow-2xs">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-slate-900 text-base font-sans">
                {activeSearch
                  ? `No products found matching "${activeSearch}"`
                  : 'No products match your selected filters'}
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto font-sans">
                Try clearing one of your active filters or searching for staples like Clover milk, Albany bread, Sunfoil oil, or large eggs.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 px-4 py-2.5 rounded-lg bg-[#FFE600] text-slate-950 font-bold text-xs font-sans cursor-pointer shadow-xs"
              >
                View All Products
              </button>
            </div>
          )}
        </div>
      </>
      )}

      {/* Smooth Pagination: Load More */}
      {!isSearchingRealTime && processedProducts.length > visibleCount && (
        <div className="flex flex-col items-center gap-2 pt-4">
          <button
            type="button"
            onClick={() => setVisibleCount(prev => prev + PAGE_SIZE)}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-900 font-extrabold text-xs cursor-pointer shadow-2xs transition-all active:scale-[0.99]"
          >
            Load More Products ({processedProducts.length - visibleCount} remaining)
          </button>
          <span className="text-[11px] text-slate-500 font-medium tabular-nums">
            Showing {displayedProducts.length} of {processedProducts.length} items
          </span>
        </div>
      )}

      {/* 5. Product Deep Comparison Modal / Bottom Sheet */}
      <AnimatePresence>
        {inspectProduct && (
          <div
            className="fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Compare prices for ${inspectProduct.name}`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => openInspectProduct(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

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
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://placehold.co/120x120?text=${encodeURIComponent(
                        inspectProduct.name.charAt(0)
                      )}`;
                    }}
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
                                  <span className="text-slate-400 truncate">• {nearestBranch.mallOrCenter}</span>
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
                    const prod = inspectProduct;
                    openInspectProduct(null);
                    handleSafeAddToBasket(prod);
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

      {/* 18+ Liquor Age Restriction Confirmation Modal */}
      {pendingAgeProduct && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm your age"
          onClick={() => setPendingAgeProduct(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 shadow-xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full border-2 border-red-600 text-red-600 font-black text-base flex items-center justify-center mx-auto bg-red-50">
              18+
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-extrabold text-slate-950 font-sans">
                Confirm Your Age (18+)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-900">{pendingAgeProduct.name}</span> is an age-restricted liquor item. Not for Persons Under the Age of 18.
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingAgeProduct(null)}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Under 18
              </button>
              <button
                type="button"
                onClick={() => {
                  try { sessionStorage.setItem('chuse_age_18_verified', 'true'); } catch {}
                  setAgeVerified(true);
                  addToBasket(pendingAgeProduct.id);
                  setPendingAgeProduct(null);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-950 text-[#FFE600] font-bold text-xs hover:bg-slate-800 cursor-pointer"
              >
                I am 18 or older
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}




