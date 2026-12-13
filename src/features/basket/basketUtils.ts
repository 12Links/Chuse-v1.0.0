import type { BasketItem, Product, StoreId, StorePrice } from '../../types';
import { STORES } from '../../data/catalog';
import { RETAILER_THEMES } from '../../lib/retailerTokens';
import { extractLoyaltyDeal, getEffectiveStoreUnitPrice } from '../../lib/loyaltyPricing';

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

export interface LoyaltyNudge {
  productId: string;
  productName: string;
  storeId: StoreId;
  text: string;
  potentialSavings: number;
}

export interface BestSplitSummary {
  itemCount: number;
  splitTotal: number;
  cheapestSingleStoreTotal: number;
  cheapestSingleStoreName: string;
  savingsVsSingleStore: number;
  savingsVsHighest: number;
  storeCount: number;
  storeIds: StoreId[];
  unlockableLoyaltySavings: number;
  loyaltyNudges: LoyaltyNudge[];
}

export function evaluateStoreLinePrice(
  sp: StorePrice,
  quantity: number,
  linkedStoreSet?: Set<StoreId>
) {
  const deal = extractLoyaltyDeal(sp);
  const hasLinkedCard = linkedStoreSet ? linkedStoreSet.has(sp.storeId) : true;
  return getEffectiveStoreUnitPrice({
    basePrice: sp.price,
    shelfPrice: sp.originalPrice,
    quantity,
    deal,
    hasLinkedCard,
  });
}

export function computeBestSplitSummary(
  basket: BasketItem[],
  products: Product[],
  excludedStores: StoreId[] = [],
  linkedStores?: StoreId[]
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
      unlockableLoyaltySavings: 0,
      loyaltyNudges: [],
    };
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const excludedSet = new Set(excludedStores);
  const linkedStoreSet = linkedStores ? new Set(linkedStores) : undefined;

  let itemCount = 0;
  let splitTotal = 0;
  let highestTotal = 0;
  let unlockableLoyaltySavings = 0;
  const usedStores = new Set<StoreId>();
  const loyaltyNudges: LoyaltyNudge[] = [];

  const hydrated: Array<{ product: Product; quantity: number }> = [];
  for (const item of basket) {
    const product = productMap.get(item.productId);
    if (!product) continue;
    hydrated.push({ product, quantity: item.quantity });
    itemCount += item.quantity;

    const evaluated = product.prices
      .filter((pr) => pr.inStock && pr.price > 0 && !excludedSet.has(pr.storeId))
      .map((pr) => ({
        sp: pr,
        evalResult: evaluateStoreLinePrice(pr, item.quantity, linkedStoreSet),
      }))
      .sort((a, b) => a.evalResult.lineTotal - b.evalResult.lineTotal);

    if (evaluated.length > 0) {
      const winner = evaluated[0];
      const highest = evaluated[evaluated.length - 1];
      splitTotal += winner.evalResult.lineTotal;
      highestTotal += highest.evalResult.lineTotal;
      usedStores.add(winner.sp.storeId);

      // Surface multi-buy ("Add 1 more for 2 for R34") or card-linking nudges
      const bestNudgeOffer = evaluated.find((e) => e.evalResult.nudgeText);
      if (bestNudgeOffer?.evalResult.nudgeText) {
        unlockableLoyaltySavings += bestNudgeOffer.evalResult.potentialSavings;
        loyaltyNudges.push({
          productId: product.id,
          productName: product.name,
          storeId: bestNudgeOffer.sp.storeId,
          text: bestNudgeOffer.evalResult.nudgeText,
          potentialSavings: bestNudgeOffer.evalResult.potentialSavings,
        });
      }
    }
  }

  // Cheapest single-store trip across allowed stores (with multi-buy & loyalty discounts applied)
  const singleTotals = STORES.filter((s) => !excludedSet.has(s.id))
    .map((store) => {
      let total = 0;
      let available = 0;
      for (const { product, quantity } of hydrated) {
        const pr = product.prices.find(
          (p) => p.storeId === store.id && p.inStock && p.price > 0
        );
        if (pr) {
          total += evaluateStoreLinePrice(pr, quantity, linkedStoreSet).lineTotal;
          available += 1;
        }
      }
      return {
        storeId: store.id,
        name: RETAILER_THEMES[store.id]?.shortName || store.name,
        total: Number(total.toFixed(2)),
        missing: hydrated.length - available,
        available,
      };
    })
    .filter((s) => s.available > 0)
    .sort((a, b) => a.missing - b.missing || a.total - b.total);

  const cheapestSingle = singleTotals[0];
  const cheapestSingleStoreTotal = cheapestSingle ? cheapestSingle.total : splitTotal;
  const savingsVsSingleStore = Math.max(0, Number((cheapestSingleStoreTotal - splitTotal).toFixed(2)));
  const savingsVsHighest = Math.max(0, Number((highestTotal - splitTotal).toFixed(2)));

  return {
    itemCount,
    splitTotal: Number(splitTotal.toFixed(2)),
    cheapestSingleStoreTotal,
    cheapestSingleStoreName: cheapestSingle?.name || '',
    savingsVsSingleStore,
    savingsVsHighest,
    storeCount: usedStores.size,
    storeIds: Array.from(usedStores),
    unlockableLoyaltySavings: Number(unlockableLoyaltySavings.toFixed(2)),
    loyaltyNudges,
  };
}