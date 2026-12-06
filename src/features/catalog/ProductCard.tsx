import React from 'react';
import { Plus, Minus, Trash2, Heart, CreditCard } from 'lucide-react';
import type { Product } from '../../types';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../../lib/retailerTokens';
import type { analyzePriceTiming } from '../../lib/priceTiming';
import { getShortDealBadge, isProductAgeRestricted } from './catalogUtils';
import { triggerHaptic } from '../../lib/haptics';

type TimingResult = ReturnType<typeof analyzePriceTiming>;

interface ProductCardProps {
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
  basketQty,
  isTracked,
  matchesUserCard,
  timing,
  onInspect,
  onToggleTrack,
  onAdd,
  onUpdateQuantity,
  onRemove,
}: ProductCardProps) {
  const validPrices = product.prices.filter((pr) => pr.inStock && pr.price > 0);
  const sortedPrices = [...validPrices].sort((a, b) => a.price - b.price);
  const cheapest = sortedPrices[0];
  const secondCheapest = sortedPrices[1];
  const highest = sortedPrices[sortedPrices.length - 1];
  const bestRetailer = cheapest ? RETAILER_THEMES[cheapest.storeId] : null;

  const unitPriceInfo = calculateNormalizedUnitPrice(cheapest?.price || 0, product.unit);

  const hasPromo =
    cheapest?.onSpecial || (highest && cheapest && highest.price > cheapest.price * 1.08);
  const strikethroughPrice = cheapest?.onSpecial
    ? Math.round(cheapest.price * 1.18 * 100) / 100
    : highest && cheapest && highest.price > cheapest.price * 1.05
      ? highest.price
      : null;

  const promoBadgeText = hasPromo
    ? getShortDealBadge(cheapest?.storeId, cheapest?.specialDetail)
    : '';

  return (
    <article
      className="bg-[var(--surface-elevated)] rounded-xl border border-[var(--border-subtle)] p-2.5 sm:p-3 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-600 transition-colors group relative min-w-0"
      id={`product-card-${product.id}`}
    >
      <div>
        {/* 1. Product Image Container */}
        <div
          onClick={() => onInspect(product)}
          className="relative h-36 sm:h-40 w-full rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5 mb-2 flex items-center justify-center cursor-pointer transition-colors group-hover:bg-slate-100/70 dark:group-hover:bg-slate-800 overflow-hidden"
        >
          <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5">
            {isProductAgeRestricted(product) && (
              <span
                className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center"
                title="Not for Persons Under the Age of 18"
              >
                <svg viewBox="0 0 32 32" className="w-7 h-7">
                  <circle cx="16" cy="16" r="13.5" fill="#ffffff" stroke="#b91c1c" strokeWidth="2.5" />
                  <text
                    x="15.5"
                    y="20.5"
                    textAnchor="middle"
                    fill="#1e3a8a"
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
            {promoBadgeText ? (
              <span className="text-[10px] font-sans font-semibold whitespace-nowrap px-2 py-0.5 rounded-md bg-slate-900/90 text-white border border-slate-800/80">
                {promoBadgeText}
              </span>
            ) : timing?.status === 'buy' ? (
              <span className="text-[10px] font-sans font-semibold whitespace-nowrap px-2 py-0.5 rounded-md bg-emerald-700 text-white">
                30-day low
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('light');
              onToggleTrack(product.id);
            }}
            className={`absolute top-1.5 right-1.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition-colors active:scale-95 z-10 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 ${
              isTracked
                ? 'bg-slate-950/90 backdrop-blur-sm text-[#FFE600] border-slate-950'
                : 'bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm hover:bg-white text-slate-600 dark:text-slate-300 hover:text-slate-950 border-slate-200/80 dark:border-slate-700 shadow-2xs'
            }`}
            title={isTracked ? 'Saved to tracked staples' : 'Track staple for price drops'}
            aria-label={isTracked ? 'Untrack staple' : 'Track staple'}
          >
            <Heart
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isTracked ? 'text-red-500 fill-red-500' : ''}`}
            />
          </button>

          <img
            src={product.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300'}
            alt={product.name}
            className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal transition-transform duration-200 group-hover:scale-[1.03]"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.target as HTMLImageElement).src = `https://placehold.co/200x200?text=${encodeURIComponent(
                product.name.charAt(0)
              )}`;
            }}
          />
        </div>

        {/* 2. Product Name & Pack Size Metadata */}
        <div className="mb-1.5">
          <span className="text-[11px] font-sans font-medium text-[var(--text-secondary)] block truncate mb-0.5">
            {product.category}
            {product.unit ? ` · ${product.unit}` : ''}
          </span>
          <h4
            onClick={() => onInspect(product)}
            className="font-semibold text-[var(--text-primary)] text-xs sm:text-[13.5px] leading-snug line-clamp-2 min-h-[2.2rem] cursor-pointer font-sans"
          >
            {product.name}
          </h4>
        </div>

        {/* 3. Lowest Price + Always-Visible Calculated Unit Price + Store Badge */}
        <div className="pt-1.5 border-t border-[var(--border-subtle)] mb-2 space-y-1">
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-extrabold text-[var(--text-primary)] font-sans tracking-tight tabular-nums">
                R{cheapest ? cheapest.price.toFixed(2) : '--'}
              </span>
              {strikethroughPrice && strikethroughPrice > (cheapest?.price || 0) && (
                <span className="text-[11px] text-[var(--text-secondary)] line-through font-medium tabular-nums">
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

          {/* Dedicated Unit Price Row (always visible whenever pack size parses) */}
          {unitPriceInfo && (
            <div className="flex items-center justify-between gap-1 text-[11px] font-sans text-[var(--text-secondary)] tabular-nums">
              <span className="font-medium">{unitPriceInfo.formatted}</span>
              {matchesUserCard && bestRetailer && (
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded shrink-0"
                  title={`Matches your ${bestRetailer.loyaltyProgram} card`}
                >
                  <CreditCard className="w-2.5 h-2.5" />
                  <span>Card</span>
                </span>
              )}
            </div>
          )}

          {/* Store Comparison Count + Next Store Delta */}
          <div className="flex items-center justify-between gap-1 text-[11px] font-sans">
            <button
              type="button"
              onClick={() => onInspect(product)}
              className="text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap hover:underline cursor-pointer text-left"
              title="Compare prices across supermarkets"
            >
              <span className="sm:hidden tabular-nums">
                {sortedPrices.length} {sortedPrices.length === 1 ? 'store' : 'stores'}
              </span>
              <span className="hidden sm:inline tabular-nums">
                Compare {sortedPrices.length} {sortedPrices.length === 1 ? 'store' : 'stores'}
              </span>
            </button>

            {secondCheapest ? (
              <span className="text-[var(--text-secondary)] shrink-0 tabular-nums">
                next +R{(secondCheapest.price - (cheapest?.price || 0)).toFixed(2)}
              </span>
            ) : !unitPriceInfo && matchesUserCard && bestRetailer ? (
              <span
                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded shrink-0"
                title={`Matches your ${bestRetailer.loyaltyProgram} card`}
              >
                <CreditCard className="w-2.5 h-2.5" />
                <span>Card</span>
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* 4. Single Clear Add / Quantity Stepper */}
      <div className="pt-1.5 border-t border-[var(--border-subtle)]">
        {basketQty > 0 ? (
          <div className="w-full flex items-center justify-between bg-slate-950 text-white rounded-xl p-0.5 min-h-[40px] sm:min-h-[42px]">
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
              className="w-9 h-9 rounded-lg hover:bg-slate-800 active:scale-95 flex items-center justify-center text-[#FFE600] transition-all cursor-pointer"
              aria-label={
                basketQty <= 1
                  ? `Remove ${product.name} from basket`
                  : `Decrease quantity of ${product.name}`
              }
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
              onClick={() => {
                triggerHaptic('light');
                onUpdateQuantity(product.id, 1);
              }}
              className="w-9 h-9 rounded-lg hover:bg-slate-800 active:scale-95 flex items-center justify-center text-[#FFE600] transition-all cursor-pointer"
              aria-label={`Increase quantity of ${product.name}`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onAdd(product);
            }}
            className="w-full min-h-[40px] sm:min-h-[42px] px-3 rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] active:scale-[0.98] text-slate-950 font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 font-sans border border-amber-300/80"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add</span>
          </button>
        )}
      </div>
    </article>
  );
});
