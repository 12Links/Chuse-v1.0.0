import React, { useState, useMemo } from 'react';
import { Product, StoreId, BasketItem } from '../types';
import { STORES } from '../data/catalog';
import {
  Plus,
  Minus,
  Trash2,
  Percent,
  Tag,
  Layers,
  ExternalLink,
  ShoppingCart,
  TrendingDown,
} from 'lucide-react';
import { PriceHistoryChart } from './PriceHistoryChart';
import { StapleTimingSection } from './StapleTimingSection';
import {
  analyzePriceTiming,
  getTrackedStapleIds,
  toggleTrackStaple,
} from '../lib/priceTiming';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../lib/retailerTokens';
import { ResponsiveModal } from './ui/responsive-modal';
import { triggerHaptic } from '../lib/haptics';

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
  basket,
}: InteractiveSpecialDealsProps) {
  const [quickFilter, setQuickFilter] = useState<SpecialFilter>('all');
  const [storeFilter, setStoreFilter] = useState<StoreId | 'all'>('all');
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [trackedIds, setTrackedIds] = useState<string[]>(() => getTrackedStapleIds());

  const allSpecials = useMemo(() => {
    return products.flatMap((p) =>
      p.prices
        .filter((pr) => pr.onSpecial && pr.inStock && pr.price > 0)
        .map((pr) => {
          const store = STORES.find((s) => s.id === pr.storeId);
          if (!store) return null;
          const otherStorePrices = p.prices
            .filter((other) => other.inStock && other.price > 0 && other.storeId !== pr.storeId)
            .map((other) => other.price);
          const avgOtherPrice =
            otherStorePrices.length > 0
              ? otherStorePrices.reduce((a, b) => a + b, 0) / otherStorePrices.length
              : pr.price * 1.2;
          const diffPct = Math.max(
            5,
            Math.round(((avgOtherPrice - pr.price) / Math.max(avgOtherPrice, 1)) * 100)
          );
          const isMultiBuy = Boolean(
            pr.specialDetail && /buy\s*\d|for\s*r|combo|bulk/i.test(pr.specialDetail)
          );
          return {
            product: p,
            store,
            priceInfo: pr,
            avgOtherPrice,
            diffPct,
            isMultiBuy,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    );
  }, [products]);

  const filteredSpecials = useMemo(() => {
    let list = allSpecials;

    if (storeFilter !== 'all') {
      list = list.filter((s) => s.store.id === storeFilter);
    }
    if (quickFilter === 'multibuys') {
      list = list.filter((s) => s.isMultiBuy);
    } else if (quickFilter === 'under50') {
      list = list.filter((s) => s.priceInfo.price < 50);
    }
    if (quickFilter === 'biggestPct') {
      list = [...list].sort((a, b) => b.diffPct - a.diffPct);
    }

    return list;
  }, [allSpecials, storeFilter, quickFilter]);

  const getBasketQty = (productId: string) =>
    basket.find((item) => item.productId === productId)?.quantity || 0;

  const chipIdle =
    'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] font-medium';
  const chipSelected =
    'bg-[#0A0A0A] dark:bg-white text-white dark:text-[#0A0A0A] border border-[#0A0A0A] dark:border-white font-semibold';

  return (
    <div id="specials-section" className="space-y-4 font-sans">
      {/* Header + Quick Filters (zero right-edge clipping) */}
      <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] font-display tracking-tight flex items-center gap-2">
              <Tag className="w-4 h-4 text-[var(--text-primary)]" />
              Weekly Supermarket Specials
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Tap any item to check 30-day price history and compare all 7 supermarkets
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-muted)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-full self-start sm:self-auto tabular-nums">
            {filteredSpecials.length} active {filteredSpecials.length === 1 ? 'special' : 'specials'}
          </span>
        </div>

        {/* Clean Wrapping Filter Rows (Deal Type + Retailer — never clips Boxer) */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'all' as SpecialFilter, label: 'All specials', icon: Tag },
              { id: 'biggestPct' as SpecialFilter, label: 'Biggest % off', icon: TrendingDown },
              { id: 'multibuys' as SpecialFilter, label: 'Multi-buys', icon: Layers },
              { id: 'under50' as SpecialFilter, label: 'Under R50', icon: Percent },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = quickFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setQuickFilter(id)}
                className={`min-h-[34px] px-3.5 rounded-full whitespace-nowrap transition-colors active:scale-[0.98] cursor-pointer flex items-center gap-1.5 ${
                  active ? chipSelected : chipIdle
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}

          <span className="hidden sm:inline-block w-px h-4 bg-[var(--border-subtle)] mx-1 shrink-0" />

          <button
            type="button"
            onClick={() => setStoreFilter('all')}
            className={`min-h-[34px] px-3.5 rounded-full text-xs whitespace-nowrap cursor-pointer active:scale-[0.98] transition-colors ${
              storeFilter === 'all' ? chipSelected : chipIdle
            }`}
          >
            All stores
          </button>

          {STORES.map((store) => {
            const theme = RETAILER_THEMES[store.id];
            const active = storeFilter === store.id;
            return (
              <button
                key={store.id}
                type="button"
                onClick={() => setStoreFilter(active ? 'all' : store.id)}
                className={`min-h-[34px] px-3.5 rounded-full text-xs whitespace-nowrap cursor-pointer active:scale-[0.98] transition-colors inline-flex items-center gap-1.5 ${
                  active ? chipSelected : chipIdle
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${theme.dotColor}`} />
                <span>{theme.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Harmonized 2-Column Mobile / 4-Column Desktop Studio Cards (identical to Groceries) */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {filteredSpecials.map((special) => {
          const qtyInBasket = getBasketQty(special.product.id);
          const theme = RETAILER_THEMES[special.store.id];
          const unitPriceInfo = calculateNormalizedUnitPrice(
            special.priceInfo.price,
            special.product.unit
          );

          return (
            <article
              key={`${special.product.id}-${special.store.id}`}
              className="ux-studio-card p-3 sm:p-3.5 flex flex-col justify-between group relative min-w-0"
              id={`special-card-${special.product.id}`}
            >
              <div>
                {/* Studio Media Container */}
                <div
                  onClick={() => setInspectProduct(special.product)}
                  className="relative h-36 sm:h-44 w-full rounded-2xl bg-white dark:bg-[#111111] p-3 mb-3 flex items-center justify-center cursor-pointer overflow-hidden border border-black/[0.04] dark:border-white/[0.06]"
                >
                  <span
                    className={`absolute top-2 left-2 z-10 text-[9.5px] font-bold px-2 py-0.5 rounded-full uppercase ${theme.badgeBg} ${theme.badgeText}`}
                  >
                    {theme.shortName}
                  </span>

                  <span className="absolute top-2 right-2 z-10 bg-[#FFE600] text-black text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums">
                    -{special.diffPct}%
                  </span>

                  <img
                    src={
                      special.product.imageUrl ||
                      `https://placehold.co/300x300/f8fafc/0f172a?text=${encodeURIComponent(special.product.name.slice(0, 14))}`
                    }
                    alt={special.product.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-contain transition-transform duration-300 ease-[cubic-bezier(0.35,0,0.36,1)] group-hover:scale-[1.07]"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://placehold.co/200x200?text=${encodeURIComponent(
                        special.product.name.charAt(0)
                      )}`;
                    }}
                  />

                  {special.product.unit && (
                    <span className="absolute bottom-2 right-2 text-[9.5px] bg-black/75 text-white px-2 py-0.5 rounded-full font-semibold backdrop-blur-sm">
                      {special.product.unit}
                    </span>
                  )}
                </div>

                {/* Title & Promo Detail */}
                <div className="mb-2">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] block truncate mb-0.5">
                    {special.product.category}
                  </span>
                  <h3
                    onClick={() => setInspectProduct(special.product)}
                    className="font-bold text-[var(--text-primary)] text-xs sm:text-[14px] leading-snug line-clamp-2 min-h-[2.3rem] cursor-pointer font-display"
                  >
                    {special.product.name}
                  </h3>
                </div>

                {special.priceInfo.specialDetail && (
                  <div className="inline-flex items-center gap-1.5 max-w-full bg-[var(--surface-muted)] border border-[var(--border-subtle)] rounded-full px-2.5 py-1 mb-2 text-[10.5px] font-semibold text-[var(--text-primary)]">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${theme.dotColor}`} />
                    <span className="truncate">{special.priceInfo.specialDetail}</span>
                  </div>
                )}

                {/* Price Block */}
                <div className="pt-2 border-t border-[var(--border-subtle)] mb-3 space-y-0.5">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="font-extrabold text-[var(--text-primary)] text-base sm:text-lg font-display tracking-tight tabular-nums">
                      R{special.priceInfo.price.toFixed(2)}
                    </span>
                    {special.avgOtherPrice > special.priceInfo.price && (
                      <span className="text-[11px] text-[var(--text-secondary)] line-through font-medium tabular-nums">
                        R{special.avgOtherPrice.toFixed(2)}
                      </span>
                    )}
                  </div>
                  {unitPriceInfo && (
                    <span className="text-[11px] text-[var(--text-secondary)] font-medium tabular-nums block">
                      {unitPriceInfo.formatted}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Row: Contained Capsule Add / Yellow Stepper */}
              <div className="mt-auto">
                {qtyInBasket > 0 ? (
                  <div className="w-full flex items-center justify-between bg-[#FFE600] text-black rounded-full p-0.5 min-h-[40px] border border-[#E5CE00]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        if (qtyInBasket <= 1) {
                          removeFromBasket?.(special.product.id);
                        } else {
                          updateQuantity?.(special.product.id, -1);
                        }
                      }}
                      className="w-9 h-9 rounded-full hover:bg-black/10 flex items-center justify-center text-black active:scale-90 transition-all cursor-pointer"
                      aria-label={
                        qtyInBasket <= 1 ? `Remove ${special.product.name}` : 'Decrease quantity'
                      }
                    >
                      {qtyInBasket <= 1 ? (
                        <Trash2 className="w-3.5 h-3.5" />
                      ) : (
                        <Minus className="w-4 h-4 stroke-[2.5]" />
                      )}
                    </button>
                    <span
                      key={qtyInBasket}
                      className="ux-badge-pop font-extrabold text-sm text-black px-2 tabular-nums"
                    >
                      {qtyInBasket}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        if (updateQuantity) {
                          updateQuantity(special.product.id, 1);
                        } else {
                          addToBasket(special.product.id);
                        }
                      }}
                      className="w-9 h-9 rounded-full hover:bg-black/10 flex items-center justify-center text-black active:scale-90 transition-all cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    id={`add-special-${special.product.id}`}
                    onClick={() => {
                      triggerHaptic('light');
                      addToBasket(special.product.id);
                    }}
                    className="ux-btn-primary w-full min-h-[40px] px-4 text-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Add to basket</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}

        {filteredSpecials.length === 0 && (
          <div className="col-span-full py-14 text-center bg-[var(--surface-elevated)] rounded-[22px] border border-[var(--border-subtle)] p-6 space-y-2.5">
            <Tag className="w-8 h-8 text-[var(--text-secondary)] mx-auto opacity-60" />
            <h3 className="font-bold text-[var(--text-primary)] text-sm">
              No matching specials right now
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Clear a store or deal filter to see all active promotions.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuickFilter('all');
                setStoreFilter('all');
              }}
              className="ux-btn-accent mt-2 px-5 py-2.5 text-xs cursor-pointer"
            >
              Show all specials
            </button>
          </div>
        )}
      </div>

      {/* ResponsiveModal Product Deep Comparison Sheet */}
      {inspectProduct && (
        <ResponsiveModal
          open={Boolean(inspectProduct)}
          onOpenChange={(open) => {
            if (!open) setInspectProduct(null);
          }}
          maxWidthClass="sm:max-w-xl"
          title={
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={
                  inspectProduct.imageUrl ||
                  `https://placehold.co/120x120/f8fafc/0f172a?text=${encodeURIComponent(inspectProduct.name.slice(0, 10))}`
                }
                alt={inspectProduct.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = `https://placehold.co/120x120?text=${encodeURIComponent(
                    inspectProduct.name.charAt(0)
                  )}`;
                }}
                className="w-11 h-11 rounded-xl object-contain bg-white p-1.5 border border-[var(--border-subtle)] shrink-0"
              />
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
                  {inspectProduct.category}
                  {inspectProduct.unit ? ` · ${inspectProduct.unit}` : ''}
                </span>
                <span className="text-sm sm:text-base font-bold text-[var(--text-primary)] leading-tight block truncate">
                  {inspectProduct.name}
                </span>
              </div>
            </div>
          }
          bodyClassName="p-4 sm:p-5 space-y-4 font-sans"
          footer={
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                addToBasket(inspectProduct.id);
                setInspectProduct(null);
              }}
              className="ux-btn-accent w-full min-h-[44px] py-3 text-xs cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Add to basket</span>
            </button>
          }
        >
          <StapleTimingSection
            product={inspectProduct}
            analysis={analyzePriceTiming(inspectProduct)}
            isTracked={trackedIds.includes(inspectProduct.id)}
            onToggleTrack={(prodId) => {
              const validPrices = inspectProduct.prices.filter((pr) => pr.inStock && pr.price > 0);
              const lowestPrice =
                validPrices.length > 0 ? Math.min(...validPrices.map((pr) => pr.price)) : undefined;
              toggleTrackStaple(prodId, {
                name: inspectProduct.name,
                currentPrice: lowestPrice,
              });
              setTrackedIds(getTrackedStapleIds());
            }}
          />

          <div className="space-y-1.5">
            {[...inspectProduct.prices]
              .filter((pr) => pr.inStock && pr.price > 0)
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
                    className={`p-3 rounded-2xl flex items-center justify-between border ${
                      isLowest
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70'
                        : 'bg-[var(--surface-studio)] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${r?.badgeBg} ${r?.badgeText}`}
                      >
                        {r?.shortName || pr.storeId}
                      </span>
                      {pr.onSpecial && (
                        <span className="text-[10.5px] font-semibold text-[#059669] dark:text-emerald-400">
                          {pr.specialDetail || 'Special'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-sm font-black tabular-nums ${
                          isLowest
                            ? 'text-[#059669] dark:text-emerald-400'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        R{pr.price.toFixed(2)}
                      </span>
                      {deepLink && (
                        <a
                          href={deepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
        </ResponsiveModal>
      )}
    </div>
  );
}

