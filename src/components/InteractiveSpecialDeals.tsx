import React, { useState, useMemo, useEffect } from 'react';
import { Product, StoreId, BasketItem } from '../types';
import { STORES } from '../data/catalog';
import {
  Plus,
  Minus,
  Trash2,
  Percent,
  Tag,
  Layers,
  X,
  ExternalLink,
  ShoppingCart,
  TrendingDown,
  Flame
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PriceHistoryChart } from './PriceHistoryChart';
import { StapleTimingSection } from './StapleTimingSection';
import { analyzePriceTiming, getTrackedStapleIds, toggleTrackStaple } from '../lib/priceTiming';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../lib/retailerTokens';

interface InteractiveSpecialDealsProps {
  products: Product[];
  addToBasket: (productId: string) => void;
  updateQuantity?: (productId: string, delta: number) => void;
  removeFromBasket?: (productId: string) => void;
  basket: BasketItem[];
  onAddLiveProducts: (newProducts: Product[]) => void;
}

type SpecialFilter = 'all' | 'biggestPct' | 'multibuys' | 'under50';

export default function InteractiveSpecialDeals({
  products,
  addToBasket,
  updateQuantity,
  removeFromBasket,
  basket
}: InteractiveSpecialDealsProps) {
  const [quickFilter, setQuickFilter] = useState<SpecialFilter>('all');
  const [storeFilter, setStoreFilter] = useState<StoreId | 'all'>('all');
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [trackedIds, setTrackedIds] = useState<string[]>(() => getTrackedStapleIds());

  useEffect(() => {
    if (!inspectProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectProduct]);

  const allSpecials = useMemo(() => {
    return products.flatMap(p =>
      p.prices
        .filter(pr => pr.onSpecial && pr.inStock && pr.price > 0)
        .map(pr => {
          const store = STORES.find(s => s.id === pr.storeId);
          if (!store) return null;
          const otherStorePrices = p.prices
            .filter(other => other.inStock && other.price > 0 && other.storeId !== pr.storeId)
            .map(other => other.price);
          const avgOtherPrice =
            otherStorePrices.length > 0
              ? otherStorePrices.reduce((a, b) => a + b, 0) / otherStorePrices.length
              : pr.price * 1.2;
          const diffPct = Math.max(
            5,
            Math.round(((avgOtherPrice - pr.price) / Math.max(avgOtherPrice, 1)) * 100)
          );
          const isMultiBuy = Boolean(pr.specialDetail && /buy\s*\d|for\s*r|combo|bulk/i.test(pr.specialDetail));
          return {
            product: p,
            store,
            priceInfo: pr,
            avgOtherPrice,
            diffPct,
            isMultiBuy
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    );
  }, [products]);

  const filteredSpecials = useMemo(() => {
    let list = allSpecials;

    if (storeFilter !== 'all') {
      list = list.filter(s => s.store.id === storeFilter);
    }

    if (quickFilter === 'multibuys') {
      list = list.filter(s => s.isMultiBuy);
    } else if (quickFilter === 'under50') {
      list = list.filter(s => s.priceInfo.price < 50);
    }

    if (quickFilter === 'biggestPct') {
      list = [...list].sort((a, b) => b.diffPct - a.diffPct);
    }

    return list;
  }, [allSpecials, storeFilter, quickFilter]);

  const getBasketQty = (productId: string) => {
    return basket.find(item => item.productId === productId)?.quantity || 0;
  };

  return (
    <div id="specials-section" className="space-y-4 font-sans">
      {/* Header + Quick Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-950 font-display uppercase tracking-tight flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-500 fill-[#FFE600]" />
              Live SA Supermarket Specials
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Tap any deal to view 30-day price history and compare all 7 stores
            </p>
          </div>
          <span className="text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg self-start sm:self-auto tabular-nums">
            {filteredSpecials.length} active {filteredSpecials.length === 1 ? 'special' : 'specials'}
          </span>
        </div>

        {/* Quick Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-xs">
          {(
            [
              { id: 'all' as SpecialFilter, label: 'All Specials', icon: Tag },
              { id: 'biggestPct' as SpecialFilter, label: 'Biggest % Off', icon: TrendingDown },
              { id: 'multibuys' as SpecialFilter, label: 'Multi-Buys', icon: Layers },
              { id: 'under50' as SpecialFilter, label: 'Under R50', icon: Percent }
            ]
          ).map(({ id, label, icon: Icon }) => {
            const active = quickFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setQuickFilter(id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 border ${
                  active
                    ? 'bg-slate-950 text-[#FFE600] border-slate-950 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}

          <span className="w-px h-4 bg-slate-300 mx-1 shrink-0" />

          <button
            type="button"
            onClick={() => setStoreFilter('all')}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer border ${
              storeFilter === 'all'
                ? 'bg-[#FFE600] text-slate-950 border-yellow-400'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            All Stores
          </button>

          {STORES.map(store => {
            const theme = RETAILER_THEMES[store.id];
            const active = storeFilter === store.id;
            return (
              <button
                key={store.id}
                type="button"
                onClick={() => setStoreFilter(active ? 'all' : store.id)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer border transition-all ${
                  active
                    ? `${theme.badgeBg} ${theme.badgeText} border-transparent shadow-xs`
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {theme.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Harmonized 2-Column Mobile / 4-Column Desktop Specials Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {filteredSpecials.map((special) => {
          const qtyInBasket = getBasketQty(special.product.id);
          const theme = RETAILER_THEMES[special.store.id];
          const unitPriceInfo = calculateNormalizedUnitPrice(special.priceInfo.price, special.product.unit);

          return (
            <div
              key={`${special.product.id}-${special.store.id}`}
              className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3.5 flex flex-col justify-between hover:border-slate-300 hover:shadow-md transition-all duration-200 shadow-2xs group relative min-w-0"
              id={`special-card-${special.product.id}`}
            >
              <div>
                {/* Packshot Box */}
                <div
                  onClick={() => setInspectProduct(special.product)}
                  className="relative aspect-square w-full rounded-lg bg-slate-50/80 p-2.5 sm:p-3 mb-2 flex items-center justify-center cursor-pointer group-hover:bg-slate-100/60 transition-colors"
                >
                  {/* Store Badge */}
                  <span
                    className={`absolute top-1.5 left-1.5 z-10 text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded shadow-xs uppercase ${theme.badgeBg} ${theme.badgeText}`}
                  >
                    {theme.shortName}
                  </span>

                  {/* Discount Badge */}
                  <span className="absolute top-1.5 right-1.5 z-10 bg-[#FFE600] text-slate-950 text-[9px] sm:text-[10px] font-black px-1.5 py-0.5 rounded border border-yellow-400 shadow-2xs tabular-nums">
                    -{special.diffPct}%
                  </span>

                  <img
                    src={special.product.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300'}
                    alt={special.product.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-contain mix-blend-multiply group-hover:scale-105 transition-transform duration-200"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://placehold.co/200x200?text=${encodeURIComponent(
                        special.product.name.charAt(0)
                      )}`;
                    }}
                  />

                  {special.product.unit && (
                    <span className="absolute bottom-1.5 right-1.5 text-[9.5px] bg-white/95 text-slate-800 px-1.5 py-0.5 rounded border border-slate-200 font-bold shadow-2xs">
                      {special.product.unit}
                    </span>
                  )}
                </div>

                {/* Title & Promo Detail */}
                <div className="mb-2">
                  <span className="text-[9.5px] sm:text-[10px] font-semibold text-slate-500 block truncate mb-0.5">
                    {special.product.category}
                  </span>
                  <h3
                    onClick={() => setInspectProduct(special.product)}
                    className="font-bold text-slate-900 text-xs sm:text-[13px] leading-snug line-clamp-2 min-h-[2.25rem] cursor-pointer hover:text-black"
                  >
                    {special.product.name}
                  </h3>
                </div>

                {special.priceInfo.specialDetail && (
                  <div className="bg-emerald-50 border border-emerald-200/80 rounded-lg px-2 py-1.5 mb-2 text-[10px] sm:text-[11px] font-bold text-emerald-900 line-clamp-1">
                    {special.priceInfo.specialDetail}
                  </div>
                )}

                {/* Price Block */}
                <div className="pt-1.5 border-t border-slate-100 mb-2.5">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="font-black text-slate-950 text-base sm:text-xl tracking-tight tabular-nums">
                      R{special.priceInfo.price.toFixed(2)}
                    </span>
                    {special.avgOtherPrice > special.priceInfo.price && (
                      <span className="text-[10px] sm:text-xs text-slate-400 line-through font-semibold tabular-nums">
                        R{special.avgOtherPrice.toFixed(2)}
                      </span>
                    )}
                  </div>
                  {unitPriceInfo && (
                    <span className="text-[10px] text-slate-500 font-semibold tabular-nums">
                      {unitPriceInfo.formatted}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Row: Add to Basket / Live Stepper + Compare */}
              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 mt-auto">
                {qtyInBasket > 0 ? (
                  <div className="flex-1 flex items-center justify-between bg-slate-950 text-white rounded-lg p-0.5 sm:p-1 shadow-xs min-h-[40px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (qtyInBasket <= 1) {
                          removeFromBasket?.(special.product.id);
                        } else {
                          updateQuantity?.(special.product.id, -1);
                        }
                      }}
                      className="w-8 h-8 rounded hover:bg-slate-800 flex items-center justify-center text-[#FFE600] active:scale-95 transition-all cursor-pointer"
                      aria-label={qtyInBasket <= 1 ? `Remove ${special.product.name}` : `Decrease quantity`}
                    >
                      {qtyInBasket <= 1 ? (
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 stroke-[3]" />
                      )}
                    </button>
                    <span className="font-black text-xs text-white px-1 tabular-nums">
                      {qtyInBasket}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity ? updateQuantity(special.product.id, 1) : addToBasket(special.product.id)
                      }
                      className="w-8 h-8 rounded hover:bg-slate-800 flex items-center justify-center text-[#FFE600] active:scale-95 transition-all cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    id={`add-special-${special.product.id}`}
                    onClick={() => addToBasket(special.product.id)}
                    className="flex-1 min-h-[40px] py-2 px-2 sm:px-3 rounded-lg bg-[#FFE600] hover:bg-yellow-400 active:scale-98 text-slate-950 font-extrabold text-[11px] sm:text-xs transition-all cursor-pointer flex items-center justify-center gap-1 border border-yellow-400 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    <span className="sm:hidden">Add</span>
                    <span className="hidden sm:inline">Add to Basket</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setInspectProduct(special.product)}
                  className="hidden sm:inline-flex min-h-[40px] items-center justify-center px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-950 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                >
                  History
                </button>
              </div>
            </div>
          );
        })}

        {filteredSpecials.length === 0 && (
          <div className="col-span-full py-14 text-center bg-white rounded-xl border border-slate-200 p-6 space-y-2">
            <Tag className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="font-bold text-slate-900 text-sm">No matching specials right now</h3>
            <p className="text-xs text-slate-500">
              Try clearing your store or deal filter to see all live promotions.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuickFilter('all');
                setStoreFilter('all');
              }}
              className="mt-2 px-4 py-2 rounded-lg bg-[#FFE600] text-slate-950 font-bold text-xs cursor-pointer"
            >
              Show All Specials
            </button>
          </div>
        )}
      </div>

      {/* Unified Product Deep Comparison Sheet (mounts PriceHistoryChart on demand) */}
      <AnimatePresence>
        {inspectProduct && (
          <div
            className="fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Compare special for ${inspectProduct.name}`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInspectProduct(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="bg-white rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl relative z-10 border border-slate-200 space-y-5 font-sans"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-2" />

              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={inspectProduct.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=120'}
                    alt={inspectProduct.name}
                    className="w-14 h-14 rounded-lg object-contain bg-slate-50 p-2 border border-slate-200 shrink-0"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-500 block">
                      {inspectProduct.category} • {inspectProduct.unit}
                    </span>
                    <h3 className="text-base font-bold text-slate-950 leading-tight">
                      {inspectProduct.name}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectProduct(null)}
                  className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-black cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <StapleTimingSection
                product={inspectProduct}
                analysis={analyzePriceTiming(inspectProduct)}
                isTracked={trackedIds.includes(inspectProduct.id)}
                onToggleTrack={(prodId) => {
                  toggleTrackStaple(prodId);
                  setTrackedIds(getTrackedStapleIds());
                }}
              />

              <div className="space-y-1.5">
                {[...inspectProduct.prices]
                  .filter(pr => pr.inStock && pr.price > 0)
                  .sort((a, b) => a.price - b.price)
                  .map((pr, idx) => {
                    const r = RETAILER_THEMES[pr.storeId];
                    const isLowest = idx === 0;
                    const deepLink = r?.appDeepLinkPrefix
                      ? `${r.appDeepLinkPrefix}${encodeURIComponent(inspectProduct.name)}`
                      : null;

                    return (
                      <div
                        key={pr.storeId}
                        className={`p-3 rounded-lg flex items-center justify-between border ${
                          isLowest
                            ? 'bg-emerald-50/70 border-emerald-300'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${r?.badgeBg} ${r?.badgeText}`}>
                            {r?.shortName || pr.storeId}
                          </span>
                          {pr.onSpecial && (
                            <span className="text-[10px] font-bold text-amber-700">
                              {pr.specialDetail || 'Special'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className={`text-sm font-black tabular-nums ${isLowest ? 'text-emerald-700' : 'text-slate-950'}`}>
                            R{pr.price.toFixed(2)}
                          </span>
                          {deepLink && (
                            <a
                              href={deepLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-slate-400 hover:text-slate-950"
                              title={`Open on ${r?.name || pr.storeId}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              <PriceHistoryChart product={inspectProduct} />

              <button
                type="button"
                onClick={() => {
                  addToBasket(inspectProduct.id);
                  setInspectProduct(null);
                }}
                className="w-full min-h-[44px] py-3 rounded-lg bg-[#FFE600] hover:bg-yellow-400 text-slate-950 font-extrabold text-xs cursor-pointer flex items-center justify-center gap-2 border border-yellow-400 shadow-xs"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Add {inspectProduct.name} to Basket</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
