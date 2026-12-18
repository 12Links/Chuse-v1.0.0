import React, { useEffect, useState } from 'react';
import { ShoppingCart, AlertCircle, Navigation, Tag, MapPin, ExternalLink, Loader2 } from 'lucide-react';
import type { Product, StoreId, StorePrice } from '../../types';
import { RETAILER_THEMES, calculateNormalizedUnitPrice } from '../../lib/retailerTokens';
import { StoreBrandLogo } from '../../components/ui/StoreBrandLogo';
import { PriceHistoryChart } from '../../components/PriceHistoryChart';
import { StapleTimingSection } from '../../components/StapleTimingSection';
import { analyzePriceTiming } from '../../lib/priceTiming';
import { getNearestBranchForStore, type UserCoordinates } from '../../lib/locationService';
import { ResponsiveModal } from '../../components/ui/responsive-modal';
import { triggerHaptic } from '../../lib/haptics';
import { fetchApi } from '../../lib/api';

type TimingResult = ReturnType<typeof analyzePriceTiming>;

const ALL_7_STORES: StoreId[] = [
  'checkers',
  'pnp',
  'shoprite',
  'woolworths',
  'spar',
  'foodlovers',
  'boxer',
];

const FLYER_ONLY_STORES = new Set<StoreId>(['spar', 'foodlovers', 'boxer']);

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
  const [livePrices, setLivePrices] = useState<StorePrice[]>([]);
  const [isCheckingLive, setIsCheckingLive] = useState(false);

  useEffect(() => {
    if (!product) {
      setLivePrices([]);
      setIsCheckingLive(false);
      return;
    }

    const cacheKey = `chuse_live_cmp_${product.id}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        setLivePrices(Array.isArray(parsed) ? parsed : []);
        setIsCheckingLive(false);
        return;
      }
    } catch {}

    const existingStores = new Set(
      product.prices.filter((p) => p.inStock && p.price > 0).map((p) => p.storeId)
    );
    if (existingStores.size >= ALL_7_STORES.length) {
      setLivePrices([]);
      setIsCheckingLive(false);
      return;
    }

    let cancelled = false;
    setLivePrices([]);
    setIsCheckingLive(true);
    const params = new URLSearchParams({
      name: product.name,
      unit: product.unit || '',
      barcode: product.barcode || '',
    });

    fetchApi(`/api/products/live-compare?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.prices)) return;
        const incoming: StorePrice[] = data.prices
          .filter((p: any) => p.storeId && Number(p.price) > 0 && !existingStores.has(p.storeId))
          .map((p: any) => ({
            storeId: p.storeId as StoreId,
            price: Number(p.price),
            inStock: true,
            onSpecial: Boolean(p.onSpecial),
            specialDetail: p.specialDetail || '',
          }));
        setLivePrices(incoming);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(incoming));
        } catch {}
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsCheckingLive(false);
      });

    return () => {
      cancelled = true;
    };
  }, [product]);

  if (!product) return null;

  const mergedByStore = new Map<StoreId, StorePrice>();
  for (const pr of product.prices) {
    if (pr.inStock && pr.price > 0) mergedByStore.set(pr.storeId, pr);
  }
  for (const pr of livePrices) {
    if (!mergedByStore.has(pr.storeId) && pr.price > 0) {
      mergedByStore.set(pr.storeId, pr);
    }
  }

  const enrichedProduct: Product = {
    ...product,
    prices: Array.from(mergedByStore.values()),
  };

  const analysis =
    livePrices.length > 0 ? analyzePriceTiming(enrichedProduct) : timing || analyzePriceTiming(enrichedProduct);
  const pricedStores = Array.from(mergedByStore.values()).sort((a, b) => a.price - b.price);
  const unpricedStores = ALL_7_STORES.filter((sid) => !mergedByStore.has(sid));
  const lowestPrice = pricedStores[0]?.price || 0;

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
            src={
              product.imageUrl ||
              `https://placehold.co/120x120/f8fafc/0f172a?text=${encodeURIComponent(product.name.slice(0, 10))}`
            }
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
              onClose();
              onAddToBasket(enrichedProduct);
            }}
            className="ux-btn-accent w-full min-h-[44px] py-3 text-xs cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Add to basket</span>
          </button>

          {onReportDiscrepancy && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReportDiscrepancy(enrichedProduct);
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
        product={enrichedProduct}
        analysis={analysis}
        isTracked={isTracked}
        onToggleTrack={onToggleTrack}
      />

      {/* 7-Store Comparison Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h5 className="text-xs font-bold text-[var(--text-primary)] font-sans tracking-tight">
              7-store price check ({pricedStores.length} of 7 verified)
            </h5>
            {isCheckingLive && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)]">
                <Loader2 className="w-3 h-3 animate-spin" />
                Checking stores...
              </span>
            )}
          </div>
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
          {pricedStores.map((pr, idx) => {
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
                className={`p-3 rounded-2xl flex items-center justify-between border transition-all ${
                  isLowest
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-[var(--surface-studio)] border-transparent hover:border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-sans font-bold shrink-0 tabular-nums ${
                      isLowest
                        ? 'bg-[#FFE600] text-black'
                        : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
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

          {unpricedStores.map((sid) => {
            const retailer = RETAILER_THEMES[sid];
            const storeDeepLink = retailer?.appDeepLinkPrefix
              ? `${retailer.appDeepLinkPrefix}${encodeURIComponent(product.name)}`
              : null;
            const nearestBranch = getNearestBranchForStore(userCoords, sid);

            return (
              <div
                key={sid}
                className="p-2.5 px-3 rounded-2xl flex items-center justify-between border border-dashed border-[var(--border-subtle)] bg-[var(--surface-studio)]/50 opacity-85"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-sans font-bold shrink-0 bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                    —
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StoreBrandLogo storeId={sid} size="sm" />
                      <span className="text-xs font-semibold text-[var(--text-primary)] font-sans">
                        {retailer?.name || sid}
                      </span>
                    </div>
                    {nearestBranch && (
                      <span className="text-[10px] text-[var(--text-secondary)] font-sans flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                        <span className="tabular-nums">{nearestBranch.distanceFormatted}</span>
                        <span className="truncate opacity-80">· {nearestBranch.mallOrCenter}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {isCheckingLive
                      ? 'Checking...'
                      : FLYER_ONLY_STORES.has(sid)
                        ? 'Not on current flyer'
                        : 'Not stocked online'}
                  </span>
                  {storeDeepLink && (
                    <a
                      href={storeDeepLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] rounded cursor-pointer transition-colors"
                      title={`Check on ${retailer?.name || sid}`}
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
        <PriceHistoryChart product={enrichedProduct} />
      </div>
    </ResponsiveModal>
  );
}

