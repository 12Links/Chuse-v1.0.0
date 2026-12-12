export interface LoyaltyDeal {
  retailer: 'boxer' | 'spar' | 'shoprite' | 'pnp' | 'checkers';
  programName: string;
  dealType: 'multi_buy' | 'card_price';
  requiredQty: number;
  bundlePrice: number;
  effectiveUnitPrice: number;
  label: string;
  validUntil?: string;
}

export function getEffectiveStoreUnitPrice({
  basePrice,
  quantity,
  deal,
  hasLinkedCard,
}: {
  basePrice: number;
  quantity: number;
  deal?: LoyaltyDeal;
  hasLinkedCard: boolean;
}): { unitPrice: number; isLoyaltyApplied: boolean; nudgeText?: string } {
  if (!deal) {
    return { unitPrice: basePrice, isLoyaltyApplied: false };
  }

  if (!hasLinkedCard) {
    return {
      unitPrice: basePrice,
      isLoyaltyApplied: false,
      nudgeText: `Link ${deal.programName} card to unlock ${deal.label}`,
    };
  }

  if (quantity < deal.requiredQty) {
    const needed = deal.requiredQty - quantity;
    return {
      unitPrice: basePrice,
      isLoyaltyApplied: false,
      nudgeText: `Add ${needed} more for ${deal.label}`,
    };
  }

  const bundles = Math.floor(quantity / deal.requiredQty);
  const remainder = quantity % deal.requiredQty;
  const total = bundles * deal.bundlePrice + remainder * basePrice;

  return {
    unitPrice: Number((total / quantity).toFixed(2)),
    isLoyaltyApplied: true,
  };
}