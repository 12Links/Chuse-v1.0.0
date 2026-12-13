import React, { useState } from 'react';
import { Plus, Minus, Trash2, Heart } from 'lucide-react';
import type { Product } from '../../types';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../../lib/retailerTokens';
import type { analyzePriceTiming } from '../../lib/priceTiming';
import { isProductAgeRestricted } from './catalogUtils';
import { ProductPackshot } from '../../components/ui/ProductPackshot';
import { triggerHaptic } from '../../lib/haptics';

type TimingResult = ReturnType<typeof analyzePriceTiming>;

import type { StoreId } from '../../types';

interface ProductCardProps {
  selectedStoreId?: StoreId | 'all';
  product: Product;
  basketQty: number;
  isTracked: boolean;
  matchesUserCard: boolean;
  timing?: TimingResult;
  onInspect: (product: Product) => void;
  onToggleTrack: (productId: string) => void;
  onAdd: (product: Product) => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onRemove?: (productId: string) => void;
}

export const ProductCard = React.memo(function ProductCard({
  product,
  selectedStoreId = 'all',
  basketQty,
  isTracked,
  matchesUserCard,
  onInspect,
  onToggleTrack,
  onAdd,
  onUpdateQuantity,
  onRemove,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const validPrices = product.prices.filter((pr) => pr.inStock && pr.price > 0);
  const sortedPrices = [...validPrices].sort((a, b) => a.price - b.price);
  const selectedStorePrice =
    selectedStoreId && selectedStoreId !== 'all'
      ? sortedPrices.find((pr) => pr.storeId === selectedStoreId)
      : undefined;
  const cheapest = selectedStorePrice || sortedPrices[0];
  const highest = sortedPrices[sortedPrices.length - 1];
  const bestRetailer = cheapest ? RETAILER_THEMES[cheapest.storeId] : null;
  const highestRetailer = highest ? RETAILER_THEMES[highest.storeId] : null;

  // Find any active multi-buy ("2 for R70") or loyalty special across stores
  const promoPool = selectedStorePrice ? [selectedStorePrice] : sortedPrices;
  const activePromo =
    promoPool.find(
      (pr) =>
        pr.onSpecial &&
        ((Number(pr.requiredQty) > 1 && Number(pr.bundlePrice) > 0) || Boolean(pr.promoType))
    ) || (cheapest?.onSpecial ? cheapest : undefined);
  const promoRetailer = activePromo ? RETAILER_THEMES[activePromo.storeId] : null;

  const isMultiBuy =
    activePromo && Number(activePromo.requiredQty) > 1 && Number(activePromo.bundlePrice) > 0;

  const multiBuyLabel = isMultiBuy
    ? `${activePromo.requiredQty} for R${Number(activePromo.bundlePrice).toFixed(0)}${
        promoRetailer ? ` · ${promoRetailer.shortName}` : ''
      }`
    : '';

  const unitPriceInfo = calculateNormalizedUnitPrice(cheapest?.price || 0, product.unit);

  const realSavingsPct =
    cheapest && highest && highest.price > cheapest.price
      ? Math.round(((highest.price - cheapest.price) / highest.price) * 100)
      : 0;

  // Top-left micro badge when item is on special or multi-buy
  const specialBadgeLabel = isMultiBuy
    ? multiBuyLabel
    : activePromo?.promoType
    ? `${activePromo.promoType}${promoRetailer ? ` · ${promoRetailer.shortName}` : ''}`
    : cheapest?.onSpecial
    ? realSavingsPct >= 5
      ? `-${realSavingsPct}% · Best Price`
      : 'Special · Best Price'
    : '';

  const showComparisonVs =
    cheapest && highest && highestRetailer && highest.storeId !== cheapest.storeId && highest.price > cheapest.price;

  return (
    <article
      className="ux-studio-card p-3 sm:p-3.5 flex flex-col justify-between group relative min-w-0"
      id={`product-card-${product.id}`}
    >
      <div>
        {/* 1. Soft Neutral 4:3 Studio Product Image Area */}
        <div
          onClick={() => onInspect(product)}
          className="relative aspect-[4/3] w-full rounded-xl bg-[var(--surface-muted)]/75 dark:bg-[#1A1E26] p-2.5 mb-3 flex items-center justify-center cursor-pointer overflow-hidden"
        >
          <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5 max-w-[calc(100%-2.75rem)]">
            {isProductAgeRestricted(product) && (
              <span
                className="w-6 h-6 rounded-full bg-white shadow-2xs flex items-center justify-center shrink-0"
                title="Not for Persons Under the Age of 18"
              >
                <svg viewBox="0 0 32 32" className="w-6 h-6">
                  <circle cx="16" cy="16" r="13.5" fill="#ffffff" stroke="#b91c1c" strokeWidth="2.5" />
                  <text
                    x="15.5"
                    y="20.5"
                    textAnchor="middle"
                    fill="#111827"
                    fontSize="13"
                    fontWeight="900"
                    fontFamily="sans-serif"
                  >
                    18
                  </text>
                  <line x1="6.5" y1="6.5" x2="25.5" y2="25.5" stroke="#b91c1c" strokeWidth="2.5" />
                </svg>
              </span>
            )}
            {specialBadgeLabel && (
              <span
                title={activePromo?.specialDetail || specialBadgeLabel}
                className={`text-[10px] font-sans font-bold whitespace-nowrap truncate px-2 py-0.5 rounded-full tabular-nums ${
                  isMultiBuy
                    ? 'bg-[#FFD600] text-[#111827] border border-[#E6C200]'
                    : 'bg-emerald-50 text-[#059669] dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/70'
                }`}
              >
                {specialBadgeLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('light');
              onToggleTrack(product.id);
            }}
            className={`absolute top-2 right-2 w-7 h-7 rounded-full border flex items-center justify-center transition-all duration-200 active:scale-90 z-10 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 ${
              isTracked
                ? 'bg-[#111827] text-[#FFD600] border-[#111827] dark:bg-white dark:text-[#111827] dark:border-white'
                : 'bg-[var(--surface-elevated)]/90 backdrop-blur-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-subtle)]'
            }`}
            title={isTracked ? 'Saved to tracked staples' : 'Track staple for price drops'}
            aria-label={isTracked ? 'Untrack staple' : 'Track staple'}
          >
            <Heart
              className={`w-3.5 h-3.5 ${isTracked ? 'fill-current' : ''}`}
            />
          </button>

          {product.imageUrl && !imgFailed ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              className="w-full h-full object-contain transition-transform duration-300 ease-[cubic-bezier(0.35,0,0.36,1)] group-hover:scale-[1.05]"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <ProductPackshot
              name={product.name}
              category={product.category}
              unit={product.unit}
              className="rounded-lg"
            />
          )}
        </div>

        {/* 2. Product Title (2-line clamp), Pack Size & Calculated Unit Price */}
        <div className="mb-3 space-y-1">
          <h4
            onClick={() => onInspect(product)}
            className="font-semibold text-[var(--text-primary)] text-[13px] sm:text-sm leading-snug line-clamp-2 min-h-[2.45rem] cursor-pointer font-display"
          >
            {product.name}
          </h4>

          <div className="flex items-center gap-1.5 text-[11px] font-sans text-[var(--text-secondary)] tabular-nums truncate">
            {product.unit && <span className="font-medium shrink-0">{product.unit}</span>}
            {product.unit && unitPriceInfo && (
              <span className="text-[var(--text-tertiary)] shrink-0">·</span>
            )}
            {unitPriceInfo && <span className="truncate">{unitPriceInfo.formatted}</span>}
          </div>
        </div>
      </div>

      {/* 3. Lowest Price + Store Badge + Comparison Text + Compact Circular Add CTA */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-base sm:text-[17px] font-extrabold text-[var(--text-primary)] font-display tracking-tight tabular-nums leading-none">
                R{cheapest ? cheapest.price.toFixed(2) : '--'}
              </span>
              {bestRetailer && (
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md font-sans tracking-tight leading-none ${bestRetailer.badgeBg} ${bestRetailer.badgeText}`}
                  title={matchesUserCard ? `Matches your ${bestRetailer.loyaltyProgram} card` : bestRetailer.name}
                >
                  {bestRetailer.shortName}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onInspect(product)}
              className="mt-1 text-[11px] font-sans text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate block max-w-full text-left cursor-pointer tabular-nums"
              title={activePromo?.specialDetail || 'Compare prices across supermarkets'}
            >
              {isMultiBuy && activePromo?.promoUnitPrice
                ? `R${Number(activePromo.promoUnitPrice).toFixed(2)} ea when you buy ${activePromo.requiredQty}`
                : showComparisonVs
                ? `vs R${highest.price.toFixed(2)} at ${highestRetailer.shortName}`
                : `${sortedPrices.length} ${sortedPrices.length === 1 ? 'store' : 'stores'} compared`}
            </button>
          </div>

          {/* Compact Circular "+" Add Button or Active Chuse Yellow Stepper */}
          {basketQty > 0 ? (
            <div className="inline-flex items-center gap-0.5 bg-[#FFD600] text-[#111827] rounded-full p-0.5 border border-[#E6C200] shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  if (basketQty <= 1) {
                    onRemove?.(product.id);
                  } else {
                    onUpdateQuantity(product.id, -1);
                  }
                }}
                className="w-7 h-7 rounded-full hover:bg-black/10 active:scale-90 flex items-center justify-center text-[#111827] transition-all cursor-pointer"
                aria-label={
                  basketQty <= 1
                    ? `Remove ${product.name} from basket`
                    : `Decrease quantity of ${product.name}`
                }
              >
                {basketQty <= 1 ? (
                  <Trash2 className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
              </button>
              <span
                key={basketQty}
                className="ux-badge-pop font-sans font-extrabold text-xs text-[#111827] min-w-[1.25rem] text-center tabular-nums"
              >
                {basketQty}
              </span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onUpdateQuantity(product.id, 1);
                }}
                className="w-7 h-7 rounded-full hover:bg-black/10 active:scale-90 flex items-center justify-center text-[#111827] transition-all cursor-pointer"
                aria-label={`Increase quantity of ${product.name}`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onAdd(product);
              }}
              className="w-9 h-9 rounded-full bg-[#111827] hover:bg-[#1F2937] dark:bg-white dark:hover:bg-slate-200 text-white dark:text-[#0D0F12] flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90"
              title={`Add ${product.name} to basket`}
              aria-label={`Add ${product.name} to basket`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
});