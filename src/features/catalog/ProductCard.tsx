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
      className="ux-studio-card p-3 sm:p-3.5 flex flex-col justify-between group relative min-w-0"
      id={`product-card-${product.id}`}
    >
      <div>
        {/* 1. Samsung Gallery Studio Media Container */}
        <div
          onClick={() => onInspect(product)}
          className="relative h-36 sm:h-44 w-full rounded-2xl bg-white dark:bg-[#111111] p-3 mb-3 flex items-center justify-center cursor-pointer overflow-hidden border border-black/[0.04] dark:border-white/[0.06]"
        >
          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5">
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
                    fill="#000000"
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
              <span className="text-[10px] font-sans font-bold whitespace-nowrap px-2.5 py-0.5 rounded-full bg-black text-white dark:bg-white dark:text-black">
                {promoBadgeText}
              </span>
            ) : timing?.status === 'buy' ? (
              <span className="text-[10px] font-sans font-bold whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[#FFE600] text-black">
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
            className={`absolute top-2 right-2 w-8 h-8 rounded-full border flex items-center justify-center transition-all duration-200 active:scale-90 z-10 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 ${
              isTracked
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : 'bg-white/90 dark:bg-black/70 backdrop-blur-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-black/10 dark:border-white/15'
            }`}
            title={isTracked ? 'Saved to tracked staples' : 'Track staple for price drops'}
            aria-label={isTracked ? 'Untrack staple' : 'Track staple'}
          >
            <Heart
              className={`w-3.5 h-3.5 ${isTracked ? 'text-[#FFE600] fill-[#FFE600]' : ''}`}
            />
          </button>

          <img
            src={product.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=300'}
            alt={product.name}
            className="w-full h-full object-contain transition-transform duration-300 ease-[cubic-bezier(0.35,0,0.36,1)] group-hover:scale-[1.07]"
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
        <div className="mb-2">
          <span className="text-[11px] font-sans font-medium text-[var(--text-secondary)] block truncate mb-0.5">
            {product.category}
            {product.unit ? ` · ${product.unit}` : ''}
          </span>
          <h4
            onClick={() => onInspect(product)}
            className="font-bold text-[var(--text-primary)] text-xs sm:text-[14px] leading-snug line-clamp-2 min-h-[2.3rem] cursor-pointer font-display"
          >
            {product.name}
          </h4>
        </div>

        {/* 3. Lowest Price + Always-Visible Calculated Unit Price + Store Badge */}
        <div className="pt-2 border-t border-[var(--border-subtle)] mb-3 space-y-1">
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-extrabold text-[var(--text-primary)] font-display tracking-tight tabular-nums">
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
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-sans tracking-tight ${bestRetailer.badgeBg} ${bestRetailer.badgeText}`}
              >
                {bestRetailer.shortName}
              </span>
            )}
          </div>

          {unitPriceInfo && (
            <div className="flex items-center justify-between gap-1 text-[11px] font-sans text-[var(--text-secondary)] tabular-nums">
              <span className="font-medium">{unitPriceInfo.formatted}</span>
              {matchesUserCard && bestRetailer && (
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#856800] dark:text-[#FFE600] bg-[#FFFBE6] dark:bg-[#2A2400] px-2 py-0.5 rounded-full shrink-0"
                  title={`Matches your ${bestRetailer.loyaltyProgram} card`}
                >
                  <CreditCard className="w-2.5 h-2.5" />
                  <span>Card</span>
                </span>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-1 text-[11px] font-sans">
            <button
              type="button"
              onClick={() => onInspect(product)}
              className="text-[#856800] dark:text-[#FFE600] font-semibold whitespace-nowrap hover:underline cursor-pointer text-left"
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
                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#856800] dark:text-[#FFE600] bg-[#FFFBE6] dark:bg-[#2A2400] px-2 py-0.5 rounded-full shrink-0"
                title={`Matches your ${bestRetailer.loyaltyProgram} card`}
              >
                <CreditCard className="w-2.5 h-2.5" />
                <span>Card</span>
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* 4. Contained Capsule Add CTA / Chuse Yellow Active Stepper */}
      <div>
        {basketQty > 0 ? (
          <div className="w-full flex items-center justify-between bg-[#FFE600] text-black rounded-full p-0.5 min-h-[40px] border border-[#E5CE00] shadow-[0_6px_18px_-6px_rgba(255,230,0,0.6)]">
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
              className="w-9 h-9 rounded-full hover:bg-black/10 active:scale-90 flex items-center justify-center text-black transition-all cursor-pointer"
              aria-label={
                basketQty <= 1
                  ? `Remove ${product.name} from basket`
                  : `Decrease quantity of ${product.name}`
              }
            >
              {basketQty <= 1 ? (
                <Trash2 className="w-3.5 h-3.5" />
              ) : (
                <Minus className="w-4 h-4 stroke-[2.5]" />
              )}
            </button>
            <span
              key={basketQty}
              className="ux-badge-pop font-sans font-extrabold text-sm text-black px-2 tabular-nums"
            >
              {basketQty}
            </span>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onUpdateQuantity(product.id, 1);
              }}
              className="w-9 h-9 rounded-full hover:bg-black/10 active:scale-90 flex items-center justify-center text-black transition-all cursor-pointer"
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
            className="ux-btn-primary w-full min-h-[40px] px-4 text-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add to basket</span>
          </button>
        )}
      </div>
    </article>
  );
});
