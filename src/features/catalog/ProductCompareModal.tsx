import React from 'react';
import { ShoppingCart, AlertCircle, Navigation, Tag, MapPin, ExternalLink } from 'lucide-react';
import type { Product, StoreId } from '../../types';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../../lib/retailerTokens';
import { StoreBrandLogo } from '../../components/ui/StoreBrandLogo';
import { PriceHistoryChart } from '../../components/PriceHistoryChart';
import { StapleTimingSection } from '../../components/StapleTimingSection';
import { analyzePriceTiming } from '../../lib/priceTiming';
import { getNearestBranchForStore, type UserCoordinates } from '../../lib/locationService';
import { ResponsiveModal } from '../../components/ui/responsive-modal';
import { triggerHaptic } from '../../lib/haptics';

type TimingResult = ReturnType<typeof analyzePriceTiming>;

interface ProductCompareModalProps {
  product: Product | null;
  onClose: () => void;
  timing?: TimingResult;
  isTracked: boolean;
  onToggleTrack: (productId: string) => void;
  userCoords: UserCoordinates;
  hasLoyaltyCardForStore: (storeId?: StoreId) => boolean;
  onAddToBasket: (product: Product) => void;
  onReportDiscrepancy?: (product: Product) => void;
  onOpenNearbyStores?: () => void;
}

export function ProductCompareModal({
  product,
  onClose,
  timing,
  isTracked,
  onToggleTrack,
  userCoords,
  hasLoyaltyCardForStore,
  onAddToBasket,
  onReportDiscrepancy,
  onOpenNearbyStores,
}: ProductCompareModalProps) {
  if (!product) return null;

  const analysis = timing || analyzePriceTiming(product);
  const sorted = [...product.prices].sort((a, b) => a.price - b.price);
  const lowestPrice = sorted[0]?.price || 0;

  return (
    <ResponsiveModal
      open={Boolean(product)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      maxWidthClass="sm:max-w-xl"
      title={
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={product.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=120'}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.target as HTMLImageElement).src = `https://placehold.co/120x120?text=${encodeURIComponent(
                product.name.charAt(0)
              )}`;
            }}
            className="w-11 h-11 rounded-lg object-contain bg-slate-50 p-1.5 border border-[var(--border-subtle)] shrink-0"
          />
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] block font-sans">
              {product.category}
              {product.unit ? ` · ${product.unit}` : ''}
            </span>
            <span className="text-sm sm:text-base font-bold text-[var(--text-primary)] leading-tight font-sans block truncate">
              {product.name}
            </span>
          </div>
        </div>
      }
      bodyClassName="p-4 sm:p-5 space-y-5 font-sans"
      footer={
        <div className="space-y-2.5 font-sans">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              const prod = product;
              onClose();
              onAddToBasket(prod);
            }}
            className="w-full min-h-[44px] py-3 rounded-xl bg-[#FFE600] hover:bg-[#F5DC00] text-slate-950 font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-2 border border-amber-300 shadow-xs"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Add to Basket</span>
          </button>

          {onReportDiscrepancy && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  const prodToReport = product;
                  onClose();
                  onReportDiscrepancy(prodToReport);
                }}
                className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-2 inline-flex items-center gap-1 cursor-pointer"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Seen a different shelf price? Report it</span>
              </button>
            </div>
          )}
        </div>
      }
    >
      <StapleTimingSection
        product={product}
        analysis={analysis}
        isTracked={isTracked}
        onToggleTrack={onToggleTrack}
      />

      {/* 7-Store Comparison Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-bold text-[var(--text-primary)] font-sans tracking-tight">
            Price comparison across {sorted.length} stores
          </h5>
          {onOpenNearbyStores && (
            <button
              type="button"
              onClick={onOpenNearbyStores}
              className="text-[11px] font-sans font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer underline"
            >
              <Navigation className="w-3 h-3" />
              <span>Nearby branches</span>
            </button>
          )}
        </div>

        <div className="space-y-1.5 font-sans">
          {sorted.map((pr, idx) => {
            const retailer = RETAILER_THEMES[pr.storeId];
            const isLowest = idx === 0;
            const diffFromLowest = pr.price - lowestPrice;
            const diffPercent = lowestPrice > 0 ? (diffFromLowest / lowestPrice) * 100 : 0;
            const unitInfo = calculateNormalizedUnitPrice(pr.price, product.unit);
            const storeDeepLink = retailer?.appDeepLinkPrefix
              ? `${retailer.appDeepLinkPrefix}${encodeURIComponent(product.name)}`
              : null;
            const nearestBranch = getNearestBranchForStore(userCoords, pr.storeId);
            const hasCard = hasLoyaltyCardForStore(pr.storeId);

            return (
              <div
                key={pr.storeId}
                className={`p-3 rounded-xl flex items-center justify-between border transition-all ${
                  isLowest
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                    : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-sans font-bold shrink-0 tabular-nums ${
                      isLowest
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StoreBrandLogo storeId={pr.storeId} size="sm" />
                      <span className="text-xs font-bold text-[var(--text-primary)] font-sans">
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
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-bold">
                          Linked card
                        </span>
                      )}
                    </div>
                    {pr.onSpecial && (
                      <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-400 font-sans flex items-center gap-1 mt-0.5">
                        <Tag className="w-3 h-3" />
                        {pr.specialDetail || 'Special price'}
                      </span>
                    )}
                    {nearestBranch && (
                      <span className="text-[10px] text-[var(--text-secondary)] font-sans flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                        <span className="tabular-nums">{nearestBranch.distanceFormatted}</span>
                        <span className="truncate opacity-80">· {nearestBranch.mallOrCenter}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right flex items-center gap-2.5 shrink-0">
                  <div>
                    <span
                      className={`text-sm font-black font-sans tabular-nums ${
                        isLowest
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      R{pr.price.toFixed(2)}
                    </span>
                    {unitInfo && (
                      <span className="block text-[9.5px] text-[var(--text-secondary)] tabular-nums">
                        {unitInfo.formatted}
                      </span>
                    )}
                    {isLowest ? (
                      <span className="block text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400 uppercase font-sans">
                        Cheapest
                      </span>
                    ) : (
                      <span className="block text-[9.5px] font-sans text-[var(--text-secondary)] tabular-nums">
                        +{diffPercent.toFixed(1)}% (+R{diffFromLowest.toFixed(2)})
                      </span>
                    )}
                  </div>

                  {storeDeepLink && (
                    <a
                      href={storeDeepLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] rounded cursor-pointer transition-colors"
                      title={`Open on ${retailer?.name || pr.storeId}`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <PriceHistoryChart product={product} />
      </div>
    </ResponsiveModal>
  );
}
