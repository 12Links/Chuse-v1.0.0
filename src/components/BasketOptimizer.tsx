import React, { useState, useEffect, useMemo } from 'react';
import { Product, StoreId, BasketItem, UserProfile } from '../types';
import { STORES } from '../data/catalog';
import {
  ShoppingBag,
  TrendingDown,
  Trash2,
  Plus,
  Minus,
  PiggyBank,
  CheckCircle,
  Split,
  ChevronRight,
  Truck,
  Store as StoreIcon,
  CreditCard,
  Share2,
  Check,
  SlidersHorizontal,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface BasketOptimizerProps {
  products: Product[];
  basket: BasketItem[];
  updateQuantity: (productId: string, delta: number) => void;
  removeFromBasket: (productId: string) => void;
  clearBasket: () => void;
  user?: UserProfile | null;
}

interface OptimizedSplitAllocation {
  productId: string;
  productName: string;
  quantity: number;
  storeId: StoreId;
  unitPrice: number;
  lineTotal: number;
  onSpecial: boolean;
}

interface BackendOptimizationResult {
  singleStoreBest: {
    storeId: StoreId;
    total: number;
    missingItems: string[];
  } | null;
  splitStoreBest: {
    total: number;
    savingsVsSingleStore: number;
    allocations: OptimizedSplitAllocation[];
  } | null;
}

// Standard SA on-demand delivery fees (ZAR)
const DELIVERY_FEES: Record<string, number> = {
  checkers: 35.0,   // Sixty60
  pnp: 35.0,        // Pick n Pay asap!
  woolworths: 45.0, // Woolies Dash
  spar: 35.0,       // SPAR2U
  shoprite: 35.0,   // Sixty60 / Shoprite delivery
  foodlovers: 40.0,
  boxer: 35.0
};

const LOYALTY_LABELS: Record<string, string> = {
  checkers: 'Checkers Xtra Savings',
  pnp: 'Smart Shopper',
  woolworths: 'W-Rewards',
  spar: 'SPAR Rewards',
  shoprite: 'Shoprite Xtra Savings'
};

const STORE_PILL_STYLES: Record<StoreId, string> = {
  checkers: 'bg-[#006A4E] text-white',
  woolworths: 'bg-black text-white',
  pnp: 'bg-[#0B2B6B] text-white',
  shoprite: 'bg-[#DC2626] text-white',
  spar: 'bg-[#15803D] text-white',
  foodlovers: 'bg-[#365314] text-white',
  boxer: 'bg-[#EA580C] text-white'
};

export default function BasketOptimizer({
  products,
  basket,
  updateQuantity,
  removeFromBasket,
  clearBasket,
  user
}: BasketOptimizerProps) {
  const [useSplitShopping, setUseSplitShopping] = useState<boolean>(false);
  const [includeDelivery, setIncludeDelivery] = useState<boolean>(false);
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [excludedStores, setExcludedStores] = useState<StoreId[]>([]);
  const [copiedList, setCopiedList] = useState<boolean>(false);
  const [backendResult, setBackendResult] = useState<BackendOptimizationResult | null>(null);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);

  // Loyalty cards synced from user profile or toggled locally
  const [activeLoyalty, setActiveLoyalty] = useState<Record<string, boolean>>({
    checkers: true,
    pnp: true,
    woolworths: false,
    shoprite: true,
    spar: false
  });

  useEffect(() => {
    if (user?.loyaltyCards) {
      setActiveLoyalty(prev => ({ ...prev, ...user.loyaltyCards }));
    }
  }, [user]);

  const toggleStoreExclusion = (storeId: StoreId) => {
    setExcludedStores(prev =>
      prev.includes(storeId) ? prev.filter(id => id !== storeId) : [...prev, storeId]
    );
  };

  const toggleLoyaltyCard = (storeId: string) => {
    setActiveLoyalty(prev => ({ ...prev, [storeId]: !prev[storeId] }));
  };

  // Allowed stores after user exclusions
  const allowedStores = useMemo(
    () => STORES.filter(s => !excludedStores.includes(s.id)),
    [excludedStores]
  );

  // Hydrate basket items with product metadata
  const basketDetails = useMemo(() => {
    return basket
      .map(item => {
        const product = products.find(p => p.id === item.productId);
        return product
          ? {
              productId: item.productId,
              quantity: item.quantity,
              product
            }
          : null;
      })
      .filter(Boolean) as Array<{
      productId: string;
      quantity: number;
      product: Product;
    }>;
  }, [basket, products]);

  // Call FastAPI /api/py/optimize when basket or constraints change (graceful fallback to client math)
  useEffect(() => {
    if (basketDetails.length === 0) {
      setBackendResult(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsOptimizing(true);
      try {
        const payload = {
          items: basketDetails.map(b => ({
            productId: b.productId,
            quantity: b.quantity
          })),
          excludedStores,
          loyaltyCards: activeLoyalty,
          includeDelivery
        };

        const res = await fetch('/api/py/optimize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });

        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = await res.json();
          if (!controller.signal.aborted) {
            if (data?.singleStoreBest || data?.splitStoreBest) {
              setBackendResult(data);
            } else {
              setBackendResult(null);
            }
          }
        } else if (!controller.signal.aborted) {
          setBackendResult(null);
        }
      } catch {
        // Silent fallback to deterministic client optimizer
        if (!controller.signal.aborted) {
          setBackendResult(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsOptimizing(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [basketDetails, excludedStores, activeLoyalty, includeDelivery]);

  // Helper: effective unit price factoring loyalty-gated specials
  const getEffectivePrice = (priceInfo: Product['prices'][number]) => {
    if (!priceInfo.inStock || priceInfo.price <= 0) return null;
    // If item is on a loyalty-card special and user does NOT hold that card, apply a 5% non-card adjustment
    const requiresCard =
      priceInfo.onSpecial &&
      LOYALTY_LABELS[priceInfo.storeId] &&
      !activeLoyalty[priceInfo.storeId];
    return requiresCard ? Number((priceInfo.price * 1.05).toFixed(2)) : priceInfo.price;
  };

  // Calculate single-store totals across allowed retailers
  const storeTotals = useMemo(() => {
    return allowedStores.map(store => {
      let subtotal = 0;
      let availableCount = 0;

      const itemsList = basketDetails.map(item => {
        const storePriceInfo = item.product.prices.find(p => p.storeId === store.id);
        const effectivePrice = storePriceInfo ? getEffectivePrice(storePriceInfo) : null;
        const isAvailable = effectivePrice !== null;

        if (isAvailable && effectivePrice !== null) {
          subtotal += effectivePrice * item.quantity;
          availableCount++;
        }

        return {
          product: item.product,
          quantity: item.quantity,
          price: effectivePrice,
          totalItemCost: isAvailable && effectivePrice !== null ? effectivePrice * item.quantity : 0,
          isAvailable
        };
      });

      const deliveryFee = includeDelivery && availableCount > 0 ? DELIVERY_FEES[store.id] || 35 : 0;
      const total = subtotal + deliveryFee;

      return {
        store,
        subtotal,
        deliveryFee,
        total,
        itemsList,
        availableCount,
        missingCount: basketDetails.length - availableCount
      };
    });
  }, [allowedStores, basketDetails, activeLoyalty, includeDelivery]);

  // Calculate optimal multi-store split shopping list
  const { idealSplitTotal, splitSubtotal, splitDeliveryTotal, splitShoppingList, uniqueSplitStores } =
    useMemo(() => {
      let subtotal = 0;
      const storesUsed = new Set<StoreId>();

      const list = basketDetails.map(item => {
        const validOptions = item.product.prices
          .filter(p => !excludedStores.includes(p.storeId))
          .map(p => ({
            ...p,
            effectivePrice: getEffectivePrice(p)
          }))
          .filter(p => p.effectivePrice !== null)
          .sort((a, b) => (a.effectivePrice as number) - (b.effectivePrice as number));

        const cheapestOption = validOptions[0];
        const cheapestStore = cheapestOption
          ? STORES.find(s => s.id === cheapestOption.storeId) || null
          : null;
        const unitPrice = cheapestOption ? (cheapestOption.effectivePrice as number) : 0;

        if (cheapestOption && cheapestStore) {
          subtotal += unitPrice * item.quantity;
          storesUsed.add(cheapestStore.id);
        }

        return {
          product: item.product,
          quantity: item.quantity,
          bestPrice: unitPrice,
          bestStore: cheapestStore,
          onSpecial: Boolean(cheapestOption?.onSpecial)
        };
      });

      const deliveryTotal = includeDelivery
        ? Array.from(storesUsed).reduce((sum, sId) => sum + (DELIVERY_FEES[sId] || 35), 0)
        : 0;

      return {
        splitSubtotal: subtotal,
        splitDeliveryTotal: deliveryTotal,
        idealSplitTotal: subtotal + deliveryTotal,
        splitShoppingList: list,
        uniqueSplitStores: Array.from(storesUsed)
      };
    }, [basketDetails, excludedStores, activeLoyalty, includeDelivery]);

  const activeStoreTotals = storeTotals.filter(st => st.availableCount > 0);
  const sortedActiveStoreTotals = [...activeStoreTotals].sort((a, b) => {
    if (a.missingCount !== b.missingCount) {
      return a.missingCount - b.missingCount;
    }
    return a.total - b.total;
  });

  const cheapestSingleStore = sortedActiveStoreTotals[0];

  // Compare single-store spread apples-to-apples among stores with the same stock coverage tier
  const comparableStores = cheapestSingleStore
    ? sortedActiveStoreTotals.filter(st => st.missingCount === cheapestSingleStore.missingCount)
    : [];
  const highestSingleStore =
    comparableStores.length > 1 ? comparableStores[comparableStores.length - 1] : undefined;
  const maxSavings =
    highestSingleStore && cheapestSingleStore
      ? Math.max(0, highestSingleStore.total - cheapestSingleStore.total)
      : 0;

  // Count items stocked in at least one allowed store so split vs single comparison is apples-to-apples
  const stockedSplitItemCount = splitShoppingList.filter(i => i.bestStore !== null).length;
  const isSingleStoreComparableToSplit = Boolean(
    cheapestSingleStore && cheapestSingleStore.availableCount === stockedSplitItemCount
  );

  const splitSavings =
    cheapestSingleStore && isSingleStoreComparableToSplit
      ? cheapestSingleStore.total - idealSplitTotal
      : 0;

  // Copy / Share formatted shopping list for WhatsApp
  const handleShareList = async () => {
    if (activeStoreTotals.length === 0) return;
    const lines: string[] = ['*chuse. Smart Shopping List 🇿🇦*', ''];

    if (useSplitShopping) {
      lines.push(`*Mode:* Multi-Store Split (${uniqueSplitStores.length} stops)`);
      lines.push(
        `*Estimated Total:* R ${idealSplitTotal.toFixed(2)}${includeDelivery ? ' (incl. delivery)' : ''}`
      );
      lines.push('');

      uniqueSplitStores.forEach(sId => {
        const st = STORES.find(s => s.id === sId);
        const storeItems = splitShoppingList.filter(i => i.bestStore?.id === sId);
        if (st && storeItems.length > 0) {
          lines.push(`*${st.name.toUpperCase()}*`);
          storeItems.forEach(si => {
            lines.push(
              `• ${si.quantity}x ${si.product.name} — R ${(si.bestPrice * si.quantity).toFixed(2)}`
            );
          });
          lines.push('');
        }
      });
    } else if (cheapestSingleStore) {
      lines.push(`*Best Single Store:* ${cheapestSingleStore.store.name}`);
      lines.push(
        `*Estimated Total:* R ${cheapestSingleStore.total.toFixed(2)}${includeDelivery ? ' (incl. delivery)' : ''}`
      );
      lines.push('');
      cheapestSingleStore.itemsList.forEach(item => {
        if (item.isAvailable && item.price !== null) {
          lines.push(
            `• ${item.quantity}x ${item.product.name} — R ${item.totalItemCost.toFixed(2)}`
          );
        }
      });
    }

    const text = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedList(true);
      setTimeout(() => setCopiedList(false), 3000);
    } catch {
      // Fallback ignored
    }
  };

  if (basketDetails.length === 0) {
    return (
      <div
        id="basket-empty"
        className="flex flex-col items-center justify-center p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs max-w-lg mx-auto"
      >
        <div className="bg-amber-100 text-amber-800 rounded-full p-6 mb-4">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h3 className="text-xl font-black text-slate-800 mb-1">Your Basket is Empty</h3>
        <p className="text-sm text-slate-500 max-w-sm mb-6 font-semibold">
          Start browsing the SA Catalog or specials to add items and compare checkout totals across all 7 retailers in real-time.
        </p>
      </div>
    );
  }

  return (
    <div id="basket-optimizer-view" className="space-y-6">
      {/* Top Optimization Control Bar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* In-Store vs Delivery Toggle */}
          <div className="inline-flex bg-slate-100 p-1 rounded-full border border-slate-200">
            <button
              type="button"
              onClick={() => setIncludeDelivery(false)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer ${
                !includeDelivery
                  ? 'bg-slate-900 text-[#FFE600] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <StoreIcon className="w-3.5 h-3.5" />
              In-Store Pickup
            </button>
            <button
              type="button"
              onClick={() => setIncludeDelivery(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer ${
                includeDelivery
                  ? 'bg-slate-900 text-[#FFE600] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              Include Delivery Fees
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-black border transition-all cursor-pointer ${
              showFilters || excludedStores.length > 0
                ? 'bg-[#FFE600] border-yellow-400 text-slate-950'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Stores & Loyalty Cards
            {excludedStores.length > 0 && (
              <span className="bg-slate-900 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                -{excludedStores.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {backendResult && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              <Sparkles className="w-3 h-3" /> FastAPI Solver Active
            </span>
          )}
          <button
            type="button"
            onClick={handleShareList}
            disabled={activeStoreTotals.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-black bg-slate-900 text-white hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {copiedList ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#FFE600]" />
                Copied for WhatsApp!
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-[#FFE600]" />
                Share List
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expandable Store Exclusions & Loyalty Cards Drawer */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-2.5 flex items-center gap-1.5">
                  <StoreIcon className="w-3.5 h-3.5 text-amber-500" />
                  Included Supermarkets (Click to Exclude)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {STORES.map(store => {
                    const isExcluded = excludedStores.includes(store.id);
                    return (
                      <button
                        key={store.id}
                        type="button"
                        onClick={() => toggleStoreExclusion(store.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                          isExcluded
                            ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {store.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-2.5 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-amber-500" />
                  Your Active Loyalty Cards
                </h4>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(LOYALTY_LABELS).map(([storeId, label]) => {
                    const active = Boolean(activeLoyalty[storeId]);
                    return (
                      <button
                        key={storeId}
                        type="button"
                        onClick={() => toggleLoyaltyCard(storeId)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#FFE600] text-slate-950 border-yellow-400'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main 3-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Columns: Basket Items + Store Matrix */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="bg-[#FFE600] rounded-xl p-2.5 text-black shadow-md border border-yellow-300">
                  <ShoppingBag className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900">Your Shopping List</h2>
                  <p className="text-xs text-slate-400 font-bold">
                    {basketDetails.length} unique products •{' '}
                    {basketDetails.reduce((sum, i) => sum + i.quantity, 0)} total units
                  </p>
                </div>
              </div>

              <button
                id="clear-basket"
                type="button"
                onClick={clearBasket}
                className="text-xs font-black text-rose-500 inline-flex items-center gap-1.5 hover:bg-rose-50 px-3.5 py-2 rounded-full cursor-pointer transition-all"
              >
                <Trash2 className="w-4 h-4" /> Clear Basket
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto pr-2 space-y-3">
              {basketDetails.map(item => {
                const activePrices = item.product.prices
                  .filter(p => !excludedStores.includes(p.storeId))
                  .map(p => ({ ...p, effectivePrice: getEffectivePrice(p) }))
                  .filter(p => p.effectivePrice !== null)
                  .sort((a, b) => (a.effectivePrice as number) - (b.effectivePrice as number));

                const cheapest = activePrices[0];
                const bestStore = cheapest ? STORES.find(s => s.id === cheapest.storeId) : null;

                return (
                  <div
                    key={item.product.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4"
                    id={`basket-item-${item.product.id}`}
                  >
                    <div className="flex items-start gap-4">
                      {item.product.imageUrl ? (
                        <img
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-slate-200 bg-slate-50"
                        />
                      ) : (
                        <div className="bg-slate-100 rounded-2xl w-14 h-14 flex items-center justify-center font-black text-slate-600 font-sans text-sm shrink-0 uppercase border border-slate-200">
                          {item.product.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h4 className="font-extrabold text-slate-800 text-base leading-snug">
                          {item.product.name}
                        </h4>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2.5 py-0.5 font-bold font-sans border border-slate-200">
                            {item.product.unit}
                          </span>
                          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">
                            {item.product.category}
                          </span>
                        </div>

                        {bestStore && cheapest && cheapest.effectivePrice !== null && (
                          <div className="flex items-center gap-1 mt-2 text-[11px] font-bold text-emerald-600">
                            <CheckCircle className="w-3.5 h-3.5" />
                            Cheapest at {bestStore.name} (R {cheapest.effectivePrice.toFixed(2)})
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6">
                      {/* Quantity selectors */}
                      <div className="flex items-center bg-slate-50 p-1 rounded-full border border-slate-200">
                        <button
                          id={`minus-qty-${item.product.id}`}
                          type="button"
                          onClick={() => updateQuantity(item.product.id, -1)}
                          className="p-1.5 hover:bg-white rounded-full active:scale-95 transition-all text-slate-500 cursor-pointer disabled:opacity-40"
                          disabled={item.quantity <= 1}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <span className="w-8 text-center font-bold text-slate-800 font-sans text-sm leading-none">
                          {item.quantity}
                        </span>

                        <button
                          id={`plus-qty-${item.product.id}`}
                          type="button"
                          onClick={() => updateQuantity(item.product.id, 1)}
                          className="p-1.5 hover:bg-white rounded-full active:scale-95 transition-all text-slate-500 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-col items-end min-w-[80px]">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                          Best Line
                        </span>
                        <span className="font-black text-slate-800 text-base font-sans leading-tight mt-0.5">
                          R{' '}
                          {(cheapest && cheapest.effectivePrice !== null
                            ? cheapest.effectivePrice * item.quantity
                            : 0
                          ).toFixed(2)}
                        </span>

                        <button
                          id={`remove-${item.product.id}`}
                          type="button"
                          onClick={() => removeFromBasket(item.product.id)}
                          className="text-[10px] text-slate-400 font-bold uppercase hover:text-rose-500 mt-1 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Store-By-Store Matrix */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-black text-slate-800 text-lg">Store-By-Store Item Comparison</h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-widest">
                    <th className="pb-3">Product Name</th>
                    {allowedStores.map(s => (
                      <th key={s.id} className="pb-3 text-center">
                        {s.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {basketDetails.map(item => {
                    const rowPrices = allowedStores.map(s => {
                      const pr = item.product.prices.find(p => p.storeId === s.id);
                      return {
                        storeId: s.id,
                        raw: pr,
                        effective: pr ? getEffectivePrice(pr) : null
                      };
                    });

                    const minEffective = Math.min(
                      ...rowPrices
                        .map(r => r.effective)
                        .filter((v): v is number => v !== null)
                    );

                    return (
                      <tr key={item.product.id} className="text-sm">
                        <td className="py-4 font-bold text-slate-800 pr-3">
                          <div>{item.product.name}</div>
                          <span className="text-[10px] text-slate-400 font-sans block mt-0.5">
                            Qty: {item.quantity}
                          </span>
                        </td>

                        {rowPrices.map(cell => {
                          const isCheapest =
                            cell.effective !== null && cell.effective === minEffective;

                          return (
                            <td key={cell.storeId} className="py-4 text-center">
                              {cell.effective !== null ? (
                                <div className="flex flex-col items-center">
                                  <span
                                    className={`font-sans text-sm font-bold ${
                                      isCheapest ? 'text-emerald-600 font-black' : 'text-slate-700'
                                    }`}
                                  >
                                    R {(cell.effective * item.quantity).toFixed(2)}
                                  </span>
                                  {cell.raw?.onSpecial && (
                                    <span className="text-[9px] bg-amber-100/70 text-amber-800 rounded px-1.5 py-0.5 mt-1 font-bold">
                                      SPECIAL
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-slate-300 font-semibold font-sans">
                                  OOS
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Comparison Center & Split-Store Trip */}
        <div className="space-y-6">
          <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-sm relative overflow-hidden flex flex-col justify-between border border-slate-800">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#FFE600]/10 rounded-full blur-2xl" />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-slate-100 text-lg flex items-center gap-2">
                  <PiggyBank className="w-5 h-5 text-[#FFE600]" />
                  Comparison Center
                </h3>
                {isOptimizing && (
                  <span className="text-[10px] text-[#FFE600] font-bold animate-pulse">
                    Syncing...
                  </span>
                )}
              </div>

              {activeStoreTotals.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700 text-xs text-slate-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  {excludedStores.length > 0
                    ? 'All stores with stock are currently excluded. Re-enable a retailer above.'
                    : 'None of the selected items are currently in stock at surveyed retailers.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {sortedActiveStoreTotals.map(item => {
                      const isCheapestSingle =
                        cheapestSingleStore && cheapestSingleStore.store.id === item.store.id;

                      return (
                        <div
                          key={item.store.id}
                          className={`p-4 rounded-2xl flex items-center justify-between border ${
                            isCheapestSingle
                              ? 'bg-slate-800/90 border-emerald-500/50'
                              : 'bg-slate-800/45 border-slate-800'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-white text-sm">
                                {item.store.name}
                              </span>
                              {isCheapestSingle && (
                                <span className="bg-emerald-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                                  Best Single Store
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 font-bold">
                              {item.availableCount} / {basketDetails.length} Items
                              {item.missingCount > 0 && (
                                <span className="text-amber-400 font-sans ml-1">
                                  ({item.missingCount} OOS)
                                </span>
                              )}
                              {includeDelivery && (
                                <span className="text-slate-400 block text-[10px]">
                                  Incl. R {item.deliveryFee.toFixed(2)} delivery
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest block">
                              Total
                            </span>
                            <span
                              className={`font-sans font-extrabold text-base ${
                                isCheapestSingle ? 'text-emerald-400 text-lg' : 'text-slate-100'
                              }`}
                            >
                              R {item.total.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {cheapestSingleStore && highestSingleStore && maxSavings > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-800 text-slate-400 text-sm space-y-3">
                <div className="flex items-center justify-between font-bold">
                  <span className="inline-flex items-center gap-1">
                    <TrendingDown className="w-4 h-4 text-emerald-400" />
                    Single-Store Spread:
                  </span>
                  <span className="text-emerald-400 font-extrabold font-sans text-lg">
                    R {maxSavings.toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Shopping at{' '}
                  <span className="text-white font-bold">{cheapestSingleStore.store.name}</span>{' '}
                  instead of {highestSingleStore.store.name} saves you R {maxSavings.toFixed(2)}.
                </p>
              </div>
            )}
          </div>

          {/* Multi-Store Split Shopping Card */}
          <div className="bg-amber-100/20 border border-amber-200 rounded-3xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="bg-[#FFE600] rounded-2xl p-2.5 text-black border border-yellow-300 shadow-sm shrink-0">
                <Split className="w-5 h-5 text-black" />
              </div>
              <div>
                <span className="text-[10px] bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-black uppercase tracking-wider">
                  Multi-Store Optimizer
                </span>
                <h4 className="font-bold text-slate-800 text-base mt-2">
                  Split-Store Shopping Trip ({uniqueSplitStores.length} Stores)
                </h4>
                <p className="text-xs text-slate-500 mt-1 font-semibold leading-relaxed">
                  {!isSingleStoreComparableToSplit
                    ? `No single retailer stocks all ${stockedSplitItemCount} available items—splitting across ${uniqueSplitStores.length} stores completes your basket.`
                    : splitSavings > 0
                    ? `Save an extra R ${splitSavings.toFixed(2)} by splitting across ${uniqueSplitStores.length} stores.`
                    : includeDelivery
                    ? 'Multiple delivery fees make a single-store order cheaper right now.'
                    : 'Your single-store winner already matches the lowest split total!'}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 divide-y divide-slate-100 shadow-sm border border-amber-200">
              <div className="flex justify-between py-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <span>Smart Split Total:</span>
                <span className="font-sans text-amber-700 text-sm font-extrabold">
                  R {idealSplitTotal.toFixed(2)}
                </span>
              </div>
              {includeDelivery && (
                <div className="flex justify-between py-2 text-[11px] font-bold text-slate-400">
                  <span>Items R {splitSubtotal.toFixed(2)} + Delivery R {splitDeliveryTotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between py-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <span>Single Store Best:</span>
                <span className="font-sans text-slate-700">
                  R {cheapestSingleStore ? cheapestSingleStore.total.toFixed(2) : '0.00'}
                </span>
              </div>
              <div
                className={`flex justify-between py-2.5 pt-3 text-xs font-black px-2 rounded-xl mt-2 select-none ${
                  isSingleStoreComparableToSplit && splitSavings > 0
                    ? 'text-emerald-900 bg-emerald-100/60'
                    : 'text-slate-600 bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-1 text-[11px]">
                  <PiggyBank className="w-4 h-4 text-amber-600" /> Net Split Advantage:
                </span>
                <span className="font-sans text-sm leading-none">
                  {!isSingleStoreComparableToSplit
                    ? `${stockedSplitItemCount}/${basketDetails.length} items covered`
                    : splitSavings >= 0
                    ? `+R ${splitSavings.toFixed(2)}`
                    : `-R ${Math.abs(splitSavings).toFixed(2)}`}
                </span>
              </div>
            </div>

            <button
              id="toggle-split-breakdown"
              type="button"
              onClick={() => setUseSplitShopping(!useSplitShopping)}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-black text-black bg-[#FFE600] hover:bg-yellow-400 active:scale-[0.98] transition-all py-3.5 rounded-full shadow-xs cursor-pointer"
            >
              {useSplitShopping ? 'Hide Split Shopping Map' : 'Show Smart Split Shopping Map'}
              <ChevronRight
                className={`w-4 h-4 transition-transform ${useSplitShopping ? 'rotate-90' : ''}`}
              />
            </button>

            <AnimatePresence>
              {useSplitShopping && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden space-y-2 max-h-[320px] overflow-y-auto pr-1"
                >
                  {splitShoppingList.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-white p-3.5 rounded-2xl border border-slate-200 text-xs flex justify-between items-center shadow-xs"
                    >
                      <div className="space-y-0.5 pr-2">
                        <span className="font-extrabold text-slate-800 block">
                          {item.product.name}
                        </span>
                        <div className="text-[10px] text-slate-400 font-bold flex items-center gap-1.5 mt-0.5">
                          <span>Qty: {item.quantity}</span>
                          <span>•</span>
                          <span className="text-emerald-600 font-black font-sans">
                            R {item.bestPrice.toFixed(2)} each
                          </span>
                        </div>
                      </div>

                      {item.bestStore ? (
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0 ${
                            STORE_PILL_STYLES[item.bestStore.id] || 'bg-slate-800 text-white'
                          }`}
                        >
                          {item.bestStore.name}
                        </span>
                      ) : (
                        <span className="text-[10px] uppercase font-bold text-slate-400">OOS</span>
                      )}
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}