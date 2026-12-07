import type { Product } from '../../types';

export interface Aisle {
  id: string;
  name: string;
  thumbnail: string;
}

export type PromoFilter = 'all' | 'specials' | 'multibuys' | 'drops' | 'tracked';
export type DietaryFilter = 'Halaal' | 'Vegan' | 'Gluten-Free';
export type CatalogSortOption = 'popular' | 'bestTimeToBuy' | 'lowestPrice' | 'biggestSavings' | 'name';

export const SUPERMARKET_AISLES: Aisle[] = [
  { id: 'All', name: 'All Aisles', thumbnail: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Milk, Dairy & Eggs', name: 'Dairy', thumbnail: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Bakery & Bread', name: 'Bakery', thumbnail: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Pantry Staples', name: 'Pantry', thumbnail: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Breakfast & Cereals', name: 'Breakfast', thumbnail: 'https://images.unsplash.com/photo-1521483451569-e33803c0330c?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Fresh Produce', name: 'Produce', thumbnail: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Meat & Poultry', name: 'Meat', thumbnail: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Beverages', name: 'Drinks', thumbnail: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Snacks & Treats', name: 'Snacks', thumbnail: 'https://images.unsplash.com/photo-1582293041079-7814c2f12063?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Household & Cleaning', name: 'Home', thumbnail: 'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Personal Care', name: 'Personal', thumbnail: 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Baby Care', name: 'Baby', thumbnail: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Frozen', name: 'Frozen', thumbnail: 'https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Pet Care', name: 'Pets', thumbnail: 'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=240&h=240&fit=crop&auto=format&q=80' },
  { id: 'Liquor', name: 'Liquor 18+', thumbnail: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=240&h=240&fit=crop&auto=format&q=80' }
];

export function getShortDealBadge(storeId?: string, specialDetail?: string): string {
  const detail = (specialDetail || '').toLowerCase();

  if (
    detail.includes('buy 2') ||
    detail.includes('buy 3') ||
    detail.includes('combo') ||
    detail.includes('any 2') ||
    detail.includes('any 3') ||
    detail.includes('for r') ||
    detail.includes('bulk')
  ) {
    return 'Combo Deal';
  }
  if (storeId === 'checkers' || detail.includes('xtra')) {
    return 'Xtra Savings';
  }
  if (storeId === 'pnp' || detail.includes('smart')) {
    return 'Smart Shopper';
  }
  if (storeId === 'woolworths' || detail.includes('wrewards')) {
    return 'WRewards';
  }
  if (storeId === 'spar' || detail.includes('spar')) {
    return 'SPAR Rewards';
  }
  if (storeId === 'shoprite') {
    return 'Xtra Savings';
  }
  return 'Special';
}

export function normalizeCategory(cat: string): string {
  const c = (cat || '').trim().toLowerCase();
  if (c.includes('liquor') || c.includes('wine') || c.includes('alcohol')) return 'Liquor';
  if (c.includes('pet')) return 'Pet Care';
  if (c.includes('frozen')) return 'Frozen';
  if (c.includes('dairy') || c.includes('milk') || c.includes('egg')) return 'Milk, Dairy & Eggs';
  if (c.includes('breakfast') || c.includes('cereal') || c.includes('oats')) return 'Breakfast & Cereals';
  if (
    c.includes('pantry') ||
    c.includes('staple') ||
    c.includes('cupboard') ||
    c.includes('oil') ||
    c.includes('flour') ||
    c.includes('rice') ||
    c.includes('sugar') ||
    c.includes('maize') ||
    c.includes('canned') ||
    c.includes('condiment') ||
    c === 'groceries'
  ) {
    return 'Pantry Staples';
  }
  if (c.includes('bakery') || c.includes('bread')) return 'Bakery & Bread';
  if (c.includes('meat') || c.includes('poultry') || c.includes('chicken') || c.includes('beef')) return 'Meat & Poultry';
  if (c.includes('produce') || c.includes('fruit') || c.includes('veg')) return 'Fresh Produce';
  if (c.includes('beverage') || c.includes('drink') || c.includes('tea') || c.includes('coffee') || c.includes('juice')) return 'Beverages';
  if (c.includes('snack') || c.includes('sweet') || c.includes('treat') || c.includes('biscuit') || c.includes('chocolate') || c.includes('chip') || c.includes('confectionery')) return 'Snacks & Treats';
  if (c.includes('household') || c.includes('cleaning') || c.includes('detergent') || c.includes('paper')) return 'Household & Cleaning';
  if (c.includes('baby')) return 'Baby Care';
  if (c.includes('personal') || c.includes('toilet') || c.includes('beauty') || c.includes('hygiene')) return 'Personal Care';
  return cat || 'Pantry Staples';
}

export function isProductAgeRestricted(product: Product): boolean {
  const text = `${product.category} ${product.name}`.toLowerCase();
  if (/\b(ginger beer|root beer|non[- ]?alcoholic|alcohol[- ]?free|0\.0%|zero alcohol)\b/i.test(text)) {
    return false;
  }
  if (product.isAgeRestricted) return true;
  return /\b(liquor|beer|lager|cider|wine|gin|brandy|whisky|whiskey|vodka|champagne|mcc|liqueur|cognac|shiraz|pinotage|merlot|sauvignon|chardonnay|tequila|rum|spirit cooler)\b/i.test(
    text
  );
}

export function matchesDietary(product: Product, tag: DietaryFilter): boolean {
  const text = `${product.name} ${product.category}`.toLowerCase();
  if (tag === 'Halaal') {
    return (
      !isProductAgeRestricted(product) &&
      !text.includes('pork') &&
      !text.includes('bacon') &&
      !text.includes('ham') &&
      !text.includes('wine') &&
      !text.includes('liquor')
    );
  }
  if (tag === 'Vegan') {
    return (
      !text.includes('milk') &&
      !text.includes('cheese') &&
      !text.includes('butter') &&
      !text.includes('dairy') &&
      !text.includes('meat') &&
      !text.includes('beef') &&
      !text.includes('chicken') &&
      !text.includes('egg') &&
      !text.includes('yogurt') &&
      !text.includes('yoghurt') &&
      !text.includes('bacon') &&
      !text.includes('polony') &&
      !text.includes('fish')
    );
  }
  if (tag === 'Gluten-Free') {
    return (
      !text.includes('bread') &&
      !text.includes('flour') &&
      !text.includes('wheat') &&
      !text.includes('cereal') &&
      !text.includes('biscuit') &&
      !text.includes('pasta') &&
      !text.includes('oats') &&
      !text.includes('cake')
    );
  }
  return true;
}
