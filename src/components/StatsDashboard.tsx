import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from 'recharts';
import { Product, BasketItem, StoreId } from '../types';
import { STORES } from '../data/catalog';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import {
  BarChart2,
  TrendingUp,
  Award,
  Target,
  Info,
  ThumbsUp,
  Lightbulb,
  ShoppingBag,
  Package,
  ShoppingCart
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
    match: (p) => /bread|loaf/i.test(p.name)
  },
  {
    label: 'Milk 2L',
    match: (p) => /milk/i.test(p.name) && (/2\s*l/i.test(`${p.name} ${p.unit}`) || /full cream|fresh/i.test(p.name))
  },
  {
    label: 'Sugar',
    match: (p) => /sugar/i.test(p.name) && !/no sugar|sugar free|coke|cola/i.test(p.name)
  },
  {
    label: 'Cooking Oil',
    match: (p) => /sunflower|cooking oil|canola oil|sunfoil|d'lite/i.test(p.name)
  },
  {
    label: 'Eggs',
    match: (p) => /\beggs?\b/i.test(p.name)
  }
];

const ChartTooltip = ({ active, payload, unit }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-slate-950 text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-800 text-xs font-sans">
      <div className="font-bold text-slate-300 mb-0.5">{item.fullName}</div>
      <div className="text-base font-black text-[#FFE600] tabular-nums">
        {unit === 'ZAR' ? `R ${Number(item.value).toFixed(2)}` : `+${Number(item.value)}%`}
      </div>
      {item.subtitle && <div className="text-[10.5px] text-slate-400 mt-0.5">{item.subtitle}</div>}
    </div>
  );
};

export default function StatsDashboard({
  products,
  basket = [],
  onAddEssentialBasket
}: StatsDashboardProps) {
  const [activeTab, setActiveTab] = useState<'essentials' | 'myBasket' | 'markup'>('essentials');

  // Dynamically resolve the 5 SA household staples from live catalog products
  const essentialItems = useMemo(() => {
    const picked: Product[] = [];
    const usedIds = new Set<string>();

    STAPLE_RULES.forEach(rule => {
      const candidates = products
        .filter(p => !usedIds.has(p.id) && rule.match(p))
        .sort((a, b) => b.prices.filter(pr => pr.inStock && pr.price > 0).length - a.prices.filter(pr => pr.inStock && pr.price > 0).length);

      if (candidates[0]) {
        picked.push(candidates[0]);
        usedIds.add(candidates[0].id);
      }
    });

    // Fallback to top 5 most-covered products if catalog is custom/minimal
    if (picked.length === 0) {
      return products.slice(0, 5);
    }
    return picked;
  }, [products]);

  // Compute essential basket totals across all 7 canonical supermarkets
  const essentialStoreData = useMemo(() => {
    return STORES.map(store => {
      let total = 0;
      let counted = 0;
      essentialItems.forEach(item => {
        const priceInfo = item.prices?.find(pr => pr.storeId === store.id && pr.inStock && pr.price > 0);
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
        itemCount: counted,
        subtitle: `${counted}/${essentialItems.length} staples stocked`
      };
    })
      .filter(d => d.value > 0)
      .sort((a, b) => a.value - b.value);
  }, [essentialItems]);

  // Compute current user basket totals across all 7 stores
  const myBasketStoreData = useMemo(() => {
    if (basket.length === 0) return [];
    const hydrated = basket
      .map(b => ({ qty: b.quantity, product: products.find(p => p.id === b.productId) }))
      .filter((x): x is { qty: number; product: Product } => Boolean(x.product));

    return STORES.map(store => {
      let total = 0;
      let counted = 0;
      hydrated.forEach(({ qty, product }) => {
        const pr = product.prices.find(p => p.storeId === store.id && p.inStock && p.price > 0);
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
        itemCount: counted,
        subtitle: `${counted}/${hydrated.length} basket items stocked`
      };
    })
      .filter(d => d.value > 0)
      .sort((a, b) => a.value - b.value);
  }, [basket, products]);

  // Compute dynamic average markups across full live catalog
  const storeMarkups = useMemo(() => {
    return STORES.map(store => {
      let totalMarkupPct = 0;
      let countedProducts = 0;

      products.forEach(product => {
        const storePriceInfo = product.prices?.find(
          pr => pr.storeId === store.id && pr.inStock && pr.price > 0
        );
        if (!storePriceInfo) return;

        const validPrices =
          product.prices?.filter(pr => pr.inStock && pr.price > 0).map(pr => pr.price) || [];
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
        subtitle: `Avg markup vs lowest shelf across ${countedProducts} items`
      };
    }).sort((a, b) => a.value - b.value);
  }, [products]);

  const activeBasketDataset =
    activeTab === 'myBasket' && myBasketStoreData.length > 0 ? myBasketStoreData : essentialStoreData;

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
    const ids = essentialItems.map(p => p.id);
    if (onAddEssentialBasket) {
      onAddEssentialBasket(ids);
      toast.success(`Added ${ids.length} essential staples to your basket!`);
    }
  };

  return (
    <div id="stats-dashboard-view" className="space-y-6 font-sans">
      {/* Header + Quick CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-950 font-display uppercase tracking-tight">
            South African Grocery Inflation Index
          </h2>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Live multi-supermarket benchmark across all 7 major SA retailers
          </p>
        </div>

        {onAddEssentialBasket && essentialItems.length > 0 && (
          <button
            type="button"
            onClick={handleAddEssentials}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FFE600] hover:bg-yellow-400 text-slate-950 font-extrabold text-xs border border-yellow-400 shadow-xs inline-flex items-center gap-2 cursor-pointer self-start sm:self-auto transition-all active:scale-95"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Add Essential Basket ({essentialItems.length}) to Cart</span>
          </button>
        )}
      </div>

      {/* Intro Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <div
          id="metric-cheapest-basket"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-2xs flex items-start gap-4"
        >
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-700 shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              Cheapest Store Basket
            </span>
            <span className="text-lg font-black text-slate-950 block mt-1 tabular-nums">
              {cheapestEntry ? `${cheapestEntry.fullName} (R${cheapestEntry.value.toFixed(2)})` : 'N/A'}
            </span>
            <span className="text-xs text-emerald-700 font-bold block mt-1 tabular-nums">
              {spreadSavingsPct > 0
                ? `Save up to ${spreadSavingsPct}% vs highest retailer`
                : 'Lowest benchmark basket today'}
            </span>
          </div>
        </div>

        <div
          id="metric-average-basket"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-2xs flex items-start gap-4"
        >
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-700 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              {activeTab === 'myBasket' ? 'My Basket Average' : 'Average Essential Basket'}
            </span>
            <span className="text-lg font-black text-slate-950 block mt-1 tabular-nums">
              R{averageValue.toFixed(2)}
            </span>
            <span className="text-xs text-slate-600 font-semibold block mt-1">
              {activeTab === 'myBasket'
                ? `Across ${basket.length} items in your cart`
                : `Tracked across ${essentialItems.length} core SA staples`}
            </span>
          </div>
        </div>

        <div
          id="metric-premium-basket"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-2xs flex items-start gap-4"
        >
          <div className="bg-slate-950 rounded-xl p-3 text-[#FFE600] shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 block">
              Highest Retailer Index
            </span>
            <span className="text-lg font-black text-slate-950 block mt-1 tabular-nums">
              {premiumEntry ? `${premiumEntry.fullName} (R${premiumEntry.value.toFixed(2)})` : 'N/A'}
            </span>
            <span className="text-xs text-rose-600 font-bold block mt-1 tabular-nums">
              {cheapestEntry && premiumEntry
                ? `+R${(premiumEntry.value - cheapestEntry.value).toFixed(2)} spread vs cheapest`
                : 'No spread data'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Chart + Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div
          id="chart-comparison-container"
          className="lg:col-span-2 bg-white rounded-xl p-5 sm:p-6 border border-slate-200 shadow-2xs space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-950 text-base sm:text-lg flex items-center gap-2 font-display uppercase tracking-tight">
                <BarChart2 className="w-5 h-5 text-emerald-700 shrink-0" />
                {activeTab === 'essentials'
                  ? 'Essential SA Grocery Basket Cost (ZAR)'
                  : activeTab === 'myBasket'
                  ? 'My Current Basket Across 7 Stores'
                  : 'Catalog Average Markup vs Lowest Price (%)'}
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {activeTab === 'essentials'
                  ? essentialItems.map(i => i.name.split(' ').slice(0, 2).join(' ')).join(' · ')
                  : activeTab === 'myBasket'
                  ? 'Tap any bar to inspect store total and item coverage'
                  : 'Lower % means consistently closer to the cheapest price across the catalog'}
              </p>
            </div>

            <div className="flex flex-wrap bg-slate-100 p-1 rounded-lg text-xs font-bold gap-1 self-start border border-slate-200">
              <button
                type="button"
                id="tab-stat-basket"
                onClick={() => setActiveTab('essentials')}
                className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                  activeTab === 'essentials'
                    ? 'bg-slate-950 text-[#FFE600] shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Staples Basket
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('myBasket')}
                className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                  activeTab === 'myBasket'
                    ? 'bg-slate-950 text-[#FFE600] shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                My Basket ({basket.length})
              </button>
              <button
                type="button"
                id="tab-stat-markup"
                onClick={() => setActiveTab('markup')}
                className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                  activeTab === 'markup'
                    ? 'bg-slate-950 text-[#FFE600] shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Avg Markups
              </button>
            </div>
          </div>

          {activeTab === 'myBasket' && myBasketStoreData.length === 0 ? (
            <div className="h-[280px] flex flex-col items-center justify-center text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 space-y-2">
              <ShoppingBag className="w-8 h-8 text-slate-300" />
              <p className="text-sm font-bold text-slate-700">Your basket is currently empty</p>
              <p className="text-xs text-slate-500 max-w-xs">
                Add items from Groceries or tap "Add Essential Basket" above to compare your personal cart across all 7 retailers.
              </p>
            </div>
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeTab === 'markup' ? storeMarkups : activeBasketDataset}
                  margin={{ top: 12, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="shortName"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                    dy={6}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 600 }}
                    tickFormatter={(val) =>
                      activeTab === 'markup' ? `${val}%` : `R${Math.round(Number(val))}`
                    }
                    width={52}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    content={<ChartTooltip unit={activeTab === 'markup' ? 'PCT' : 'ZAR'} />}
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48}>
                    {(activeTab === 'markup' ? storeMarkups : activeBasketDataset).map((entry) => (
                      <Cell key={entry.storeId} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Included Essentials Pill Strip */}
          {activeTab === 'essentials' && essentialItems.length > 0 && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                Tracked Staples:
              </span>
              {essentialItems.map(item => (
                <span
                  key={item.id}
                  className="text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded-full"
                >
                  {item.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Consumer Tips & Analytics Sidebar */}
        <div className="space-y-5">
          <div className="bg-slate-950 text-white rounded-xl p-5 shadow-xs space-y-4 border border-slate-800">
            <h4 className="font-extrabold text-base flex items-center gap-1.5 text-[#FFE600] font-display uppercase tracking-tight">
              <Info className="w-5 h-5 shrink-0" />
              SA Budgeting Insights
            </h4>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed font-medium">
              <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
                <span className="text-white font-extrabold flex items-center gap-1.5 mb-1">
                  <Lightbulb className="w-4 h-4 text-[#FFE600] shrink-0" />
                  <span>Smart Shopper & Xtra Savings</span>
                </span>
                Checkers Xtra Savings and Pick n Pay Smart Shopper cards unlock instant shelf markdowns up to 20%. Link your cards in Settings!
              </div>

              <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
                <span className="text-white font-extrabold flex items-center gap-1.5 mb-1">
                  <ShoppingBag className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Fresh Produce Rule</span>
                </span>
                Woolworths leads on shelf life while Food Lover's Market regularly undercuts national chains on seasonal produce bundles.
              </div>

              <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800">
                <span className="text-white font-extrabold flex items-center gap-1.5 mb-1">
                  <Package className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Bulk Staples Deals</span>
                </span>
                Maize meal, sunflower oil, flour, and sugar consistently track lowest in bulk packs at Boxer and Shoprite.
              </div>
            </div>
          </div>

          <div
            id="bargain-meter-box"
            className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 space-y-3"
          >
            <h4 className="font-extrabold text-emerald-950 text-sm flex items-center gap-1.5">
              <ThumbsUp className="w-4 h-4 text-emerald-700" />
              Inflation Bargain Meter
            </h4>
            <p className="text-xs text-emerald-900/80 font-medium leading-relaxed">
              Comparing across all 7 SA retailers unlocks meaningful weekly savings when promo flyers rotate every Thursday.
            </p>
            <div className="bg-white rounded-lg p-3 border border-emerald-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600">Current Spread:</span>
              <span className="text-emerald-700 font-black tabular-nums">
                {spreadSavingsPct > 0 ? `Up to ${spreadSavingsPct}% Savings` : 'Live Index Active'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
