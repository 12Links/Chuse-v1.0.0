import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Product, BasketItem, StoreId } from '../types';
import { STORES } from '../data/catalog';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import { StoreBrandLogo } from './ui/RetailerLogos';
import { SAMSUNG_EASE } from '../lib/motion';
import {
  Lightbulb,
  ShoppingBag,
  Package,
  ShoppingCart,
  ArrowRight,
  ThumbsUp,
} from 'lucide-react';
import { toast } from 'sonner';

interface StatsDashboardProps {
  products: Product[];
  basket?: BasketItem[];
  onAddEssentialBasket?: (productIds: string[]) => void;
}

const STAPLE_RULES: Array<{ label: string; match: (p: Product) => boolean }> = [
  {
    label: 'Bread',
    match: (p) => /bread|loaf/i.test(p.name),
  },
  {
    label: 'Milk 2L',
    match: (p) =>
      /milk/i.test(p.name) &&
      (/2\s*l/i.test(`${p.name} ${p.unit}`) || /full cream|fresh/i.test(p.name)),
  },
  {
    label: 'Sugar',
    match: (p) => /sugar/i.test(p.name) && !/no sugar|sugar free|coke|cola/i.test(p.name),
  },
  {
    label: 'Cooking Oil',
    match: (p) => /sunflower|cooking oil|canola oil|sunfoil|d'lite/i.test(p.name),
  },
  {
    label: 'Eggs',
    match: (p) => /\beggs?\b/i.test(p.name),
  },
];

interface StoreMetricRow {
  storeId: StoreId;
  shortName: string;
  fullName: string;
  color: string;
  value: number;
  subtitle: string;
}

export default function StatsDashboard({
  products,
  basket = [],
  onAddEssentialBasket,
}: StatsDashboardProps) {
  const [activeTab, setActiveTab] = useState<'essentials' | 'myBasket' | 'markup'>('essentials');
  const [heroTilt, setHeroTilt] = useState({ x: 0, y: 0 });
  const [hoveredStore, setHoveredStore] = useState<StoreId | null>(null);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({
      x: Number((-ny * 6).toFixed(2)),
      y: Number((nx * 8).toFixed(2)),
    });
  };

  // Dynamically resolve the 5 SA household staples from live catalog products
  const essentialItems = useMemo(() => {
    const picked: Product[] = [];
    const usedIds = new Set<string>();

    STAPLE_RULES.forEach((rule) => {
      const candidates = products
        .filter((p) => !usedIds.has(p.id) && rule.match(p))
        .sort(
          (a, b) =>
            b.prices.filter((pr) => pr.inStock && pr.price > 0).length -
            a.prices.filter((pr) => pr.inStock && pr.price > 0).length
        );

      if (candidates[0]) {
        picked.push(candidates[0]);
        usedIds.add(candidates[0].id);
      }
    });

    if (picked.length === 0) return products.slice(0, 5);
    return picked;
  }, [products]);

  const essentialStoreData = useMemo<StoreMetricRow[]>(() => {
    return STORES.map((store) => {
      let total = 0;
      let counted = 0;
      essentialItems.forEach((item) => {
        const priceInfo = item.prices?.find(
          (pr) => pr.storeId === store.id && pr.inStock && pr.price > 0
        );
        if (priceInfo) {
          total += priceInfo.price;
          counted++;
        }
      });

      const theme = RETAILER_THEMES[store.id];
      return {
        storeId: store.id,
        shortName: theme.shortName,
        fullName: theme.name,
        color: theme.accentColor,
        value: Number(total.toFixed(2)),
        subtitle: `${counted}/${essentialItems.length} staples stocked`,
      };
    })
      .filter((d) => d.value > 0)
      .sort((a, b) => a.value - b.value);
  }, [essentialItems]);

  const myBasketStoreData = useMemo<StoreMetricRow[]>(() => {
    if (basket.length === 0) return [];
    const hydrated = basket
      .map((b) => ({ qty: b.quantity, product: products.find((p) => p.id === b.productId) }))
      .filter((x): x is { qty: number; product: Product } => Boolean(x.product));

    return STORES.map((store) => {
      let total = 0;
      let counted = 0;
      hydrated.forEach(({ qty, product }) => {
        const pr = product.prices.find(
          (p) => p.storeId === store.id && p.inStock && p.price > 0
        );
        if (pr) {
          total += pr.price * qty;
          counted++;
        }
      });

      const theme = RETAILER_THEMES[store.id];
      return {
        storeId: store.id,
        shortName: theme.shortName,
        fullName: theme.name,
        color: theme.accentColor,
        value: Number(total.toFixed(2)),
        subtitle: `${counted}/${hydrated.length} basket items stocked`,
      };
    })
      .filter((d) => d.value > 0)
      .sort((a, b) => a.value - b.value);
  }, [basket, products]);

  const storeMarkups = useMemo<StoreMetricRow[]>(() => {
    return STORES.map((store) => {
      let totalMarkupPct = 0;
      let countedProducts = 0;

      products.forEach((product) => {
        const storePriceInfo = product.prices?.find(
          (pr) => pr.storeId === store.id && pr.inStock && pr.price > 0
        );
        if (!storePriceInfo) return;

        const validPrices =
          product.prices?.filter((pr) => pr.inStock && pr.price > 0).map((pr) => pr.price) || [];
        if (validPrices.length === 0) return;

        const minPrice = Math.min(...validPrices);
        if (minPrice > 0) {
          totalMarkupPct += ((storePriceInfo.price - minPrice) / minPrice) * 100;
          countedProducts++;
        }
      });

      const theme = RETAILER_THEMES[store.id];
      const pct = countedProducts > 0 ? Math.round(totalMarkupPct / countedProducts) : 0;
      return {
        storeId: store.id,
        shortName: theme.shortName,
        fullName: theme.name,
        color: theme.accentColor,
        value: pct,
        subtitle: `Avg vs lowest shelf (${countedProducts.toLocaleString('en-ZA')} items)`,
      };
    }).sort((a, b) => a.value - b.value);
  }, [products]);

  const activeBasketDataset =
    activeTab === 'myBasket' && myBasketStoreData.length > 0
      ? myBasketStoreData
      : essentialStoreData;

  const activeRows = activeTab === 'markup' ? storeMarkups : activeBasketDataset;
  const maxBarValue = useMemo(() => {
    const vals = activeRows.map((r) => r.value);
    return vals.length > 0 ? Math.max(...vals, 1) : 1;
  }, [activeRows]);

  const cheapestEntry = activeBasketDataset[0];
  const premiumEntry = activeBasketDataset[activeBasketDataset.length - 1];
  const averageValue =
    activeBasketDataset.length > 0
      ? activeBasketDataset.reduce((sum, s) => sum + s.value, 0) / activeBasketDataset.length
      : 0;
  const spreadSavingsPct =
    cheapestEntry && premiumEntry && premiumEntry.value > 0
      ? Math.round(((premiumEntry.value - cheapestEntry.value) / premiumEntry.value) * 100)
      : 0;

  const handleAddEssentials = () => {
    if (essentialItems.length === 0) return;
    const ids = essentialItems.map((p) => p.id);
    if (onAddEssentialBasket) {
      onAddEssentialBasket(ids);
      toast.success(`Added ${ids.length} essential staples to your basket!`);
    }
  };

  return (
    <div id="stats-dashboard-view" className="space-y-5 font-sans">
      {/* 1. Apple Smoked Black Glass Hero + Interactive 3D Podium KPI Cards */}
      <div
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setHeroTilt({ x: 0, y: 0 })}
        className="apple-black-glass overflow-hidden rounded-3xl p-5 sm:p-7 text-white"
      >
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          {/* Left Copy & CTA */}
          <div className="space-y-2.5 max-w-md shrink-0">
            <span className="inline-block text-[10.5px] font-bold tracking-[0.08em] uppercase text-[#FFE600]">
              South African Grocery Benchmark
            </span>
            <h2 className="text-2xl sm:text-[30px] font-extrabold font-display tracking-[-0.03em] text-white leading-tight">
              Grocery Price Index
            </h2>
            <p className="text-xs sm:text-[13px] text-white/65 leading-relaxed">
              Live {essentialItems.length}-staple household basket benchmark across all 7 major
              South African supermarkets.
            </p>

            {onAddEssentialBasket && essentialItems.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleAddEssentials}
                  className="min-h-[40px] px-5 rounded-full bg-[#FFE600] hover:bg-[#F2DA00] active:scale-95 text-[#0A0A0A] font-bold text-xs inline-flex items-center gap-2 cursor-pointer transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Add Essential Basket ({essentialItems.length})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Right 3D Perspective Podium KPI Stack */}
          <div className="chuse-3d-viewport flex-1 min-w-0">
            <div
              className="chuse-3d-stage grid grid-cols-1 sm:grid-cols-3 gap-3 transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${heroTilt.x}deg) rotateY(${heroTilt.y}deg)`,
              }}
            >
              {/* KPI 1: Cheapest Store (Front White Elevated Card) */}
              <div
                id="metric-cheapest-basket"
                className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-[0_20px_36px_-12px_rgba(0,0,0,0.6)] flex flex-col justify-between min-w-0"
                style={{
                  transform: 'translateZ(26px) rotateX(4deg) rotateY(4deg)',
                }}
              >
                <span className="text-[9.5px] font-bold tracking-[0.06em] uppercase text-[#059669]">
                  #1 Cheapest Basket
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-[#0A0A0A] font-display tracking-tight tabular-nums mt-1.5 leading-none">
                  {cheapestEntry ? `R${cheapestEntry.value.toFixed(2)}` : '—'}
                </span>
                <span className="text-[11px] font-medium text-[#6B7280] mt-2 truncate">
                  {cheapestEntry
                    ? `${cheapestEntry.fullName}${spreadSavingsPct > 0 ? ` · Save ${spreadSavingsPct}%` : ''}`
                    : 'No data'}
                </span>
              </div>

              {/* KPI 2: 7-Store Average (Apple Dark Glass) */}
              <div
                id="metric-average-basket"
                className="apple-dark-glass-card rounded-2xl p-4 flex flex-col justify-between min-w-0"
                style={{
                  transform: 'translateZ(6px) rotateX(5deg)',
                }}
              >
                <span className="text-[9.5px] font-bold tracking-[0.06em] uppercase text-[#FFE600]">
                  {activeTab === 'myBasket' ? 'My Basket Average' : '7-Store Average'}
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-white font-display tracking-tight tabular-nums mt-1.5 leading-none">
                  R{averageValue.toFixed(2)}
                </span>
                <span className="text-[11px] font-medium text-white/60 mt-2 truncate">
                  {activeTab === 'myBasket'
                    ? `Across ${basket.length} items in cart`
                    : `Across ${essentialItems.length} core SA staples`}
                </span>
              </div>

              {/* KPI 3: Highest Retailer Index (Apple Dark Glass) */}
              <div
                id="metric-premium-basket"
                className="apple-dark-glass-card rounded-2xl p-4 flex flex-col justify-between min-w-0"
                style={{
                  transform: 'translateZ(-10px) rotateX(5deg) rotateY(-4deg)',
                }}
              >
                <span className="text-[9.5px] font-bold tracking-[0.06em] uppercase text-white/60">
                  Highest Retailer
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-white font-display tracking-tight tabular-nums mt-1.5 leading-none">
                  {premiumEntry ? `R${premiumEntry.value.toFixed(2)}` : '—'}
                </span>
                <span className="text-[11px] font-medium text-white/60 mt-2 truncate tabular-nums">
                  {cheapestEntry && premiumEntry
                    ? `${premiumEntry.fullName} · +R${(premiumEntry.value - cheapestEntry.value).toFixed(2)}`
                    : 'No spread data'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main 2-Column Benchmark & Apple Glass Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Ranked 7-Store Comparison Card */}
        <div
          id="chart-comparison-container"
          className="lg:col-span-8 bg-[var(--surface-elevated)] rounded-2xl p-5 sm:p-6 border border-[var(--border-subtle)] space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-[var(--text-primary)] text-base sm:text-lg font-display tracking-tight">
                {activeTab === 'essentials'
                  ? 'Essential SA Basket Cost (ZAR)'
                  : activeTab === 'myBasket'
                    ? 'My Current Basket Across 7 Stores'
                    : 'Catalog Average Markup vs Lowest Price (%)'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {activeTab === 'essentials'
                  ? 'Sorted lowest to highest across all 7 supermarkets'
                  : activeTab === 'myBasket'
                    ? 'Live cost of your active basket at each retailer'
                    : 'Lower % means consistently closer to the cheapest price across the catalog'}
              </p>
            </div>

            {/* Spring-Animated Segmented Switcher */}
            <div className="relative inline-flex bg-[var(--surface-muted)] p-1 rounded-full text-xs font-semibold border border-[var(--border-subtle)] shrink-0 self-start sm:self-auto">
              {(
                [
                  { id: 'essentials' as const, label: 'Staples', domId: 'tab-stat-basket' },
                  { id: 'myBasket' as const, label: `My Basket (${basket.length})`, domId: 'tab-stat-my-basket' },
                  { id: 'markup' as const, label: 'Avg Markups', domId: 'tab-stat-markup' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={tab.domId}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative z-10 px-3.5 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-[#FFE600] dark:text-[#0A0A0A]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="price-index-tab-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 -z-10 rounded-full bg-[#0A0A0A] dark:bg-[#FFE600]"
                      />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {activeTab === 'myBasket' && myBasketStoreData.length === 0 ? (
              <motion.div
                key="empty-my-basket"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: SAMSUNG_EASE }}
                className="h-[260px] flex flex-col items-center justify-center text-center bg-[var(--surface)] border border-dashed border-[var(--border-subtle)] rounded-2xl p-6 space-y-2"
              >
                <ShoppingBag className="w-8 h-8 text-[var(--text-secondary)] opacity-60" />
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Your basket is currently empty
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs">
                  Add items from Groceries or tap &ldquo;Add Essential Basket&rdquo; above to
                  compare your cart across all 7 retailers.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key={`bars-${activeTab}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: SAMSUNG_EASE }}
                className="space-y-3"
              >
                {activeRows.map((row, idx) => {
                  const isBest = idx === 0;
                  const pctWidth = Math.max(
                    12,
                    Math.min(100, Math.round((row.value / maxBarValue) * 100))
                  );
                  const isHovered = hoveredStore === row.storeId;

                  return (
                    <div
                      key={row.storeId}
                      onMouseEnter={() => setHoveredStore(row.storeId)}
                      onMouseLeave={() => setHoveredStore(null)}
                      className={`rounded-xl px-2.5 py-2 -mx-2.5 transition-colors ${
                        isHovered ? 'bg-[var(--surface-muted)]/70' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {/* Uniform Logo + Store Name */}
                        <div className="flex items-center gap-2.5 w-[144px] sm:w-[182px] shrink-0 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-white border border-slate-200/90 flex items-center justify-center p-1 shrink-0">
                            <StoreBrandLogo storeId={row.storeId} size="sm" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                              {row.fullName}
                            </p>
                            <p className="text-[10px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
                              {row.subtitle}
                            </p>
                          </div>
                        </div>

                        {/* Animated Pill Bar Track */}
                        <div className="flex-1 min-w-0 h-7 rounded-full bg-[var(--surface-muted)] overflow-hidden p-0.5">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pctWidth}%` }}
                            transition={{
                              duration: 0.55,
                              delay: idx * 0.045,
                              ease: SAMSUNG_EASE,
                            }}
                            className="h-full rounded-full flex items-center justify-end pr-2.5"
                            style={{
                              backgroundColor: isBest ? '#FFE600' : row.color,
                            }}
                          >
                            {isBest && (
                              <span className="text-[9.5px] font-extrabold text-[#0A0A0A] uppercase tracking-wider whitespace-nowrap hidden sm:inline">
                                Lowest
                              </span>
                            )}
                          </motion.div>
                        </div>

                        {/* Tabular-Nums Price / Markup Value */}
                        <div className="w-[74px] sm:w-[82px] text-right shrink-0">
                          <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] font-display tabular-nums">
                            {activeTab === 'markup'
                              ? `+${row.value}%`
                              : `R${row.value.toFixed(2)}`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Included Essentials Pill Strip */}
          {activeTab === 'essentials' && essentialItems.length > 0 && (
            <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-[var(--text-secondary)] uppercase tracking-wider mr-1">
                Tracked Staples:
              </span>
              {essentialItems.map((item) => (
                <span
                  key={item.id}
                  className="text-[11px] font-medium bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] px-2.5 py-0.5 rounded-full"
                >
                  {item.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Right Apple Smoked Black Glass Insights Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="apple-black-glass text-white rounded-2xl p-5 space-y-3.5">
            <h4 className="font-bold text-base text-[#FFE600] font-display tracking-tight">
              SA Budgeting Insights
            </h4>

            <div className="space-y-2.5 text-xs text-white/70 leading-relaxed">
              <div className="apple-dark-glass-card p-3.5 rounded-xl">
                <span className="text-white font-semibold flex items-center gap-2 mb-1">
                  <Lightbulb className="w-3.5 h-3.5 text-[#FFE600] shrink-0" />
                  <span>Loyalty Card Markdowns</span>
                </span>
                Checkers Xtra Savings and Pick n Pay Smart Shopper unlock instant shelf markdowns of
                up to 20%. Link your cards in Settings to include member pricing.
              </div>

              <div className="apple-dark-glass-card p-3.5 rounded-xl">
                <span className="text-white font-semibold flex items-center gap-2 mb-1">
                  <ShoppingBag className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Fresh Produce Strategy</span>
                </span>
                Woolworths leads on shelf life while Food Lover&apos;s Market regularly undercuts
                national chains on seasonal produce bundles.
              </div>

              <div className="apple-dark-glass-card p-3.5 rounded-xl">
                <span className="text-white font-semibold flex items-center gap-2 mb-1">
                  <Package className="w-3.5 h-3.5 text-[#FFE600] shrink-0" />
                  <span>Bulk Staples Advantage</span>
                </span>
                Maize meal, sunflower oil, flour, and sugar consistently track lowest in bulk packs
                at Boxer and Shoprite.
              </div>
            </div>
          </div>

          <div
            id="bargain-meter-box"
            className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3"
          >
            <h4 className="font-bold text-[var(--text-primary)] text-sm flex items-center gap-2 font-display">
              <ThumbsUp className="w-4 h-4 text-[var(--text-secondary)]" />
              Weekly Price Spread
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Comparing across all 7 SA retailers lowers weekly spend as promo flyers rotate every
              Thursday.
            </p>
            <div className="bg-[var(--surface)] rounded-xl px-3.5 py-2.5 border border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">Current Spread</span>
              <span className="text-[#059669] dark:text-emerald-400 font-bold tabular-nums">
                {spreadSavingsPct > 0 ? `Up to ${spreadSavingsPct}% Savings` : 'Index Active'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
