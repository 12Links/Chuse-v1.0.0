import type { StoreId, StorePrice } from '../types';

export interface LoyaltyDeal {
  retailer: StoreId;
  programName: string;
  dealType: 'multi_buy' | 'card_price';
  requiredQty: number;
  bundlePrice: number;
  effectiveUnitPrice: number;
  requiresCard: boolean;
  label: string;
  validUntil?: string;
}

const PROGRAM_NAMES: Record<StoreId, string> = {
  checkers: 'Checkers Xtra Savings',
  pnp: 'Smart Shopper',
  woolworths: 'WRewards',
  spar: 'SPAR Rewards',
  shoprite: 'Shoprite Xtra Savings',
  foodlovers: 'Fresh Society',
  boxer: 'Boxer Rewards',
};

/**
 * Converts a StorePrice entry from catalog.json (populated by sync_retailer_specials.mjs)
 * into a structured LoyaltyDeal when multi-buy or card-only pricing exists.
 */
export function extractLoyaltyDeal(sp?: StorePrice | null): LoyaltyDeal | undefined {
  if (!sp || !sp.onSpecial) return undefined;

  const qty = Number(sp.requiredQty || 1);
  const isMultiBuy = qty > 1 && Number(sp.bundlePrice) > 0;
  const requiresCard = Boolean(sp.requiresCard);

  if (!isMultiBuy && !requiresCard) return undefined;

  const bundlePrice = isMultiBuy ? Number(sp.bundlePrice) : sp.price;
  const effectiveUnitPrice = isMultiBuy
    ? Number(sp.promoUnitPrice || (bundlePrice / qty).toFixed(2))
    : sp.price;

  return {
    retailer: sp.storeId,
    programName: sp.promoType || PROGRAM_NAMES[sp.storeId],
    dealType: isMultiBuy ? 'multi_buy' : 'card_price',
    requiredQty: qty,
    bundlePrice,
    effectiveUnitPrice,
    requiresCard,
    label: isMultiBuy
      ? `${qty} for R${bundlePrice.toFixed(2)}`
      : `${sp.promoType || PROGRAM_NAMES[sp.storeId]} R${effectiveUnitPrice.toFixed(2)}`,
    validUntil: sp.validUntil,
  };
}

export function getEffectiveStoreUnitPrice({
  basePrice,
  shelfPrice,
  quantity,
  deal,
  hasLinkedCard,
}: {
  basePrice: number;
  shelfPrice?: number;
  quantity: number;
  deal?: LoyaltyDeal;
  hasLinkedCard: boolean;
}): {
  unitPrice: number;
  lineTotal: number;
  isLoyaltyApplied: boolean;
  nudgeText?: string;
  potentialSavings: number;
} {
  const safeQty = Math.max(1, quantity);

  if (!deal) {
    return {
      unitPrice: basePrice,
      lineTotal: Number((basePrice * safeQty).toFixed(2)),
      isLoyaltyApplied: false,
      potentialSavings: 0,
    };
  }

  // Card-only deal where user hasn't linked the retailer's loyalty card yet
  if (deal.requiresCard && !hasLinkedCard) {
    const standardUnit = shelfPrice && shelfPrice > deal.effectiveUnitPrice ? shelfPrice : basePrice;
    const standardTotal = Number((standardUnit * safeQty).toFixed(2));
    const promoTotal =
      deal.dealType === 'multi_buy' && safeQty >= deal.requiredQty
        ? Math.floor(safeQty / deal.requiredQty) * deal.bundlePrice +
          (safeQty % deal.requiredQty) * standardUnit
        : deal.dealType === 'card_price'
        ? deal.effectiveUnitPrice * safeQty
        : standardTotal;

    const potentialSavings = Math.max(0, Number((standardTotal - promoTotal).toFixed(2)));
    return {
      unitPrice: standardUnit,
      lineTotal: standardTotal,
      isLoyaltyApplied: false,
      nudgeText: `Link ${deal.programName} card to unlock ${deal.label}`,
      potentialSavings,
    };
  }

  // Multi-buy deal ("2 for R34.00") where user hasn't added enough units yet
  if (deal.dealType === 'multi_buy' && safeQty < deal.requiredQty) {
    const needed = deal.requiredQty - safeQty;
    const bundleSavings = Math.max(
      0,
      Number((basePrice * deal.requiredQty - deal.bundlePrice).toFixed(2))
    );
    return {
      unitPrice: basePrice,
      lineTotal: Number((basePrice * safeQty).toFixed(2)),
      isLoyaltyApplied: false,
      nudgeText: `Add ${needed} more for ${deal.label}${bundleSavings > 0 ? ` (save R${bundleSavings.toFixed(2)})` : ''}`,
      potentialSavings: bundleSavings,
    };
  }

  // Apply multi-buy bundle math
  if (deal.dealType === 'multi_buy') {
    const bundles = Math.floor(safeQty / deal.requiredQty);
    const remainder = safeQty % deal.requiredQty;
    const lineTotal = Number((bundles * deal.bundlePrice + remainder * basePrice).toFixed(2));
    return {
      unitPrice: Number((lineTotal / safeQty).toFixed(2)),
      lineTotal,
      isLoyaltyApplied: true,
      potentialSavings: 0,
    };
  }

  // Apply single-unit loyalty card price
  const lineTotal = Number((deal.effectiveUnitPrice * safeQty).toFixed(2));
  return {
    unitPrice: deal.effectiveUnitPrice,
    lineTotal,
    isLoyaltyApplied: true,
    potentialSavings: 0,
  };
}