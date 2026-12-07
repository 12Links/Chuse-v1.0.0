import type { BasketItem, Product, StoreId } from '../../types';
import { STORES } from '../../data/catalog';
import { RETAILER_THEMES } from '../../lib/retailerTokens';

export const DELIVERY_FEES_ZAR: Record<StoreId, number> = {
  checkers: 35,
  pnp: 35,
  woolworths: 45,
  spar: 35,
  shoprite: 35,
  foodlovers: 40,
  boxer: 35,
};

export const EXTRA_STORE_TRADEOFF_COST = 35;

export const LOYALTY_PROGRAM_LABELS: Record<StoreId, string> = {
  checkers: 'Checkers Xtra Savings',
  pnp: 'Smart Shopper',
  woolworths: 'WRewards',
  spar: 'SPAR Rewards',
  shoprite: 'Shoprite Xtra Savings',
  foodlovers: 'Fresh Society',
  boxer: 'Boxer Rewards',
};

export const HOUSE_BRAND_SWAPS: Record<string, { targetId: string; reason: string }> = {
  'prod-milk-clover-2l': {
    targetId: 'prod-milk-parmalat-1l',
    reason: 'Swap to EverFresh 1L or store brand for daily savings',
  },
  'prod-rice-tastic-2kg': {
    targetId: 'prod-rice-spekko-2kg',
    reason: 'Spekko Long Grain 2kg is typically lower priced than Tastic',
  },
  'prod-oil-sunfoil-2l': {
    targetId: 'prod-oil-dlite-2l',
    reason: "D'lite Pure Cooking Oil saves per 2L bottle",
  },
  'prod-bread-sasko-white': {
    targetId: 'prod-bread-albany-brown',
    reason: 'Albany loaf is currently lower priced',
  },
  'prod-sugar-huletts-25kg': {
    targetId: 'prod-sugar-selati-25kg',
    reason: 'Selati White Sugar 2.5kg is currently lower priced',
  },
  'prod-flour-snowflake-25kg': {
    targetId: 'prod-flour-goldencloud-25kg',
    reason: 'Golden Cloud Cake Wheat Flour saves per pack',
  },
};

export interface BestSplitSummary {
  itemCount: number;
  splitTotal: number;
  cheapestSingleStoreTotal: number;
  cheapestSingleStoreName: string;
  savingsVsSingleStore: number;
  savingsVsHighest: number;
  storeCount: number;
  storeIds: StoreId[];
}

export function computeBestSplitSummary(
  basket: BasketItem[],
  products: Product[],
  excludedStores: StoreId[] = []
): BestSplitSummary {
  if (basket.length === 0) {
    return {
      itemCount: 0,
      splitTotal: 0,
      cheapestSingleStoreTotal: 0,
      cheapestSingleStoreName: '',
      savingsVsSingleStore: 0,
      savingsVsHighest: 0,
      storeCount: 0,
      storeIds: [],
    };
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const excludedSet = new Set(excludedStores);
  let itemCount = 0;
  let splitTotal = 0;
  let highestTotal = 0;
  const usedStores = new Set<StoreId>();

  const hydrated: Array<{ product: Product; quantity: number }> = [];
  for (const item of basket) {
    const product = productMap.get(item.productId);
    if (!product) continue;
    hydrated.push({ product, quantity: item.quantity });
    itemCount += item.quantity;

    const valid = product.prices
      .filter((pr) => pr.inStock && pr.price > 0 && !excludedSet.has(pr.storeId))
      .sort((a, b) => a.price - b.price);
    if (valid.length > 0) {
      splitTotal += valid[0].price * item.quantity;
      highestTotal += valid[valid.length - 1].price * item.quantity;
      usedStores.add(valid[0].storeId);
    }
  }

  // Cheapest single-store trip across allowed stores
  const singleTotals = STORES.filter((s) => !excludedSet.has(s.id))
    .map((store) => {
      let total = 0;
      let available = 0;
      for (const { product, quantity } of hydrated) {
        const pr = product.prices.find(
          (p) => p.storeId === store.id && p.inStock && p.price > 0
        );
        if (pr) {
          total += pr.price * quantity;
          available += 1;
        }
      }
      return {
        storeId: store.id,
        name: RETAILER_THEMES[store.id]?.shortName || store.name,
        total,
        missing: hydrated.length - available,
        available,
      };
    })
    .filter((s) => s.available > 0)
    .sort((a, b) => a.missing - b.missing || a.total - b.total);

  const cheapestSingle = singleTotals[0];
  const cheapestSingleStoreTotal = cheapestSingle ? cheapestSingle.total : splitTotal;
  const savingsVsSingleStore = Math.max(0, cheapestSingleStoreTotal - splitTotal);
  const savingsVsHighest = Math.max(0, highestTotal - splitTotal);

  return {
    itemCount,
    splitTotal,
    cheapestSingleStoreTotal,
    cheapestSingleStoreName: cheapestSingle?.name || '',
    savingsVsSingleStore,
    savingsVsHighest,
    storeCount: usedStores.size,
    storeIds: Array.from(usedStores),
  };
}
