import type { Product } from '../../types';

export interface Aisle {
  id: string;
  name: string;
  thumbnail: string;
}

export type PromoFilter = 'all' | 'compared' | 'specials' | 'multibuys' | 'drops' | 'tracked';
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

// Genuine alcoholic drinks only — never bare brand names like "two oceans" or "hunters" without drink context
const ALCOHOL_NAME_RE =
  /\b(beer|lager|cider|wine|ros[eé]\s+wine|blush\s+wine|gin|brandy|whisky|whiskey|vodka|champagne|mcc|liqueur|cognac|shiraz|pinotage|merlot|sauvignon|chardonnay|cabernet|chenin|tequila|rum|spirit cooler|brutal fruit|savanna|hunter'?s\s+(dry|gold|export|chilled)|castle lite|black label|heineken|amstel|stella artois|flying fish|bernini|smirnoff|klipdrift|richelieu|viceroy|johnnie walker|jack daniel|jameson|captain morgan|gordon'?s|tanqueray|amarula|jagermeister|j[aä]germeister|4th street|nederburg|drostdy|namaqua|robertson winery|four cousins|tall horse|kwv)\b/i;

// Non-alcoholic / non-liquor items that contain trigger words (dolls, toys, hair serum, hair colour, glasses, tumblers, vinegar, sweets, cakes)
const NON_ALCOHOLIC_RE =
  /\b(doll|toy|toys|action figure|playset|plush|lego|puzzle|hair serum|anti-frizz|hair colour|hair color|hair removal|veet|vinegar|ginger[- ]?beer|root[- ]?beer|non[- ]?alcoholic|alcohol[- ]?free|0\.0%|zero alcohol|dairy milk|chocolate|sweet|sweets|wine gums|wine cups|wine glass|champagne glass|tumbler|goblet|flute|jug|glassware|crystal|candy|fizz|soda|cola|oros|cordial|tonic|juice|cooldrink|cold drink|ice cream|rum\s*&?\s*raisin|fruit cake|brandy cake|brandy pudding|pudding|sushi|soap|hand wash|fragrance|turkish delight)\b/i;

export function classifyProductAisle(name: string, rawCategory = ''): string {
  const n = (name || '').trim().toLowerCase();
  const c = (rawCategory || '').trim().toLowerCase();

  // 1. Pet Care
  if (/\b(dog food|cat food|puppy|kitten|pet food|pedigree|whiskas|husky|bobtail|montego|eukanuba|cat litter|bird seed|rabbit pellets)\b/i.test(n)) {
    return 'Pet Care';
  }

  // 2. Baby Care
  if (/\b(nappies|nappy|diapers|huggies|pampers|baby wipes|infant formula|nan optipro|lactogen|s-?26|purity baby|cerelac|baby food|baby lotion|baby shampoo)\b/i.test(n)) {
    return 'Baby Care';
  }

  // 3. Personal Care (hair removal cream, soap, hand wash, roll-ons, skincare, dental, sanitary)
  if (/\b(hair serum|anti-frizz|hair colour|hair color|hair removal|veet|fem rose|wax strips|depilatory|roll[- ]?on|anti[- ]?perspirant|deodorant|shield|nivea|dove|rexona|vaseline|body lotion|hand ?wash|body wash|shower gel|soap bar|luxury soap|vinolia|shampoo|conditioner|toothpaste|colgate|aquafresh|toothbrush|mouthwash|razor|shaving|sanitary|pads|tampons|always|kotex|lip balm|sunscreen|face wash)\b/i.test(n)) {
    return 'Personal Care';
  }

  // 4. Household & Cleaning (toilet paper, dishwashing, laundry, bleach, air freshener, home fragrance, jugs/cups)
  if (/\b(toilet paper|toilet tissue|bathroom tissue|2[- ]?ply|1[- ]?ply|twinsaver|baby soft|dinu|kitchen towel|serviettes|dishwashing|sunlight liquid|handy andy|jik|bleach|domestos|washing powder|handwash powder|omo|ariel|surf|skip|maq|sta[- ]?soft|fabric softener|refuse bags|bin bags|air freshener|home fragrance|aer power|doom|insecticide|sponge|scourer|mop|broom|doll|toy|toys|playset|champagne glass|wine glass|tumbler|goblet|flute|crystal|wine cups|jug)\b/i.test(n)) {
    return 'Household & Cleaning';
  }

  // 5. Liquor (strictly genuine alcoholic drinks — checked AFTER NON_ALCOHOLIC_RE guard)
  if (!NON_ALCOHOLIC_RE.test(n) && ALCOHOL_NAME_RE.test(n)) {
    return 'Liquor';
  }

  // 6. Snacks & Treats (wine gums, Turkish delight, chocolates, sweets, spokies, chips, biscuits)
  if (/\b(wine gums|maynards|turkish delight|dairy milk|chocolate|cadbury|kitkat|kit kat|bar one|lunch bar|ps bar|tex|aero|smarties|jelly tots|sweets|candy|lollipop|toffee|fudge|spokies|chips|simba|lays|lay's|doritos|niknaks|nik naks|flings|ghost pops|popcorn|biscuits|oreo|tennis biscuits|eet-sum-mor|romany creams|marie biscuits|rusks|ouma|pretzels|biltong|droewors|peanuts|cashews|trail mix)\b/i.test(n)) {
    return 'Snacks & Treats';
  }

  // 7. Frozen (ice cream, frozen meals, frozen veg/chips/pies/chicken/hake)
  if (/\b(frozen|ice cream|country fresh|countryfresh|magnum|cornetto|olas|gino ginelli|mcain|mccain|oven chips|french fries|fish fingers|baby hake|sea harvest|irvin & johnson|i&j|frozen peas|frozen veg|frozen mixed|frozen chicken|iqf|braai pack frozen|samoosas|spring rolls|frozen pizza)\b/i.test(n)) {
    return 'Frozen';
  }

  // 8. Milk, Dairy & Eggs
  if (/\b(milk|clover|parmalat|long life|uht|full cream|low fat|fat free|cheese|cheddar|gouda|mozzarella|feta|cream cheese|cottage cheese|butter|rama|stork|flora|fat spread|margarine|yoghurt|yogurt|danone|nutriday|amasi|maas|cream|custard|ultramel|eggs|large eggs|extra large eggs)\b/i.test(n)) {
    return 'Milk, Dairy & Eggs';
  }

  // 9. Breakfast & Cereals
  if (/\b(corn ?flakes|weet-?bix|kellogg|bokomo|oats|jungle oats|muesli|granola|porridge|pronutro|maltabella|morvite|all[- ]?bran|rice krispies|coco pops|futurelife|peanut butter|black cat|yum yum|jam|marmalade|honey|syrup)\b/i.test(n)) {
    return 'Breakfast & Cereals';
  }

  // 10. Bakery & Bread (includes Christmas fruit cakes & puddings)
  if (/\b(bread|loaf|albany|sasko|blue ribbon|sunbake|brown bread|white bread|wholewheat|seed loaf|rolls|hotdog rolls|burger buns|pita|wraps|tortilla|croissant|muffins|scones|doughnuts|donuts|cake|cakes|fruit cake|pudding|cupcakes|swiss roll|tart)\b/i.test(n)) {
    return 'Bakery & Bread';
  }

  // 11. Meat, Poultry & Seafood (includes sushi)
  if (/\b(sushi|chicken|breast|thighs|drumsticks|wings|braai pack|beef|mince|steak|stewing beef|brisket|oxtail|lamb|mutton|pork|bacon|ham|gammon|boerewors|wors|sausage|vienna|viennas|polony|russian|burger patties|fish|hake|salmon|pilchards|lucky star|tuna|prawns)\b/i.test(n)) {
    return 'Meat & Poultry';
  }

  // 12. Beverages (cordials, tonics, ginger-beer, Oros, juice, soda, water, coffee, tea)
  if (/\b(cordial|rose's|tonic|fitch & leedes|ginger[- ]?beer|drink-o-pop|oros|juice|liquifruit|ceres|rhodes juice|cooldrink|cold drink|coca[- ]?cola|coke|fanta|sprite|stoney|schweppes|sparletta|creme soda|iron brew|twizza|kingsley|energade|powerade|red bull|monster|switch|water|still water|sparkling water|bonaqa|valpre|aquelle|coffee|nescafe|ricoffy|jacobs|frisco|tea|rooibos|five roses|joko|lipton|iced tea|hot chocolate|milo)\b/i.test(n)) {
    return 'Beverages';
  }

  // 13. Pantry Staples (includes apple cider vinegar!)
  if (/\b(vinegar|rice|spekko|tastic|maize meal|ace|white star|iwisa|nyala|flour|snowflake|golden cloud|sugar|huletts|selati|cooking oil|sunflower oil|sunfoil|d'lite|excella|olive oil|pasta|spaghetti|macaroni|penne|noodles|2 minute|maggi|spices|aromat|rajah|robertsons|salt|pepper|sauce|tomato sauce|all gold|mayonnaise|crosse & blackwell|nola|chutney|mrs balls|mustard|baked beans|koo|canned|tomato paste|soup|stock cubes|knorr|bisto|yeast|baking powder)\b/i.test(n)) {
    return 'Pantry Staples';
  }

  // 14. Fresh Produce
  if (/\b(apple|apples|banana|bananas|orange|oranges|naartjie|pear|pears|grape|grapes|strawberry|strawberries|blueberry|mango|avocado|avo|pineapple|watermelon|pawpaw|lemon|limes|potato|potatoes|onion|onions|tomato|tomatoes|carrot|carrots|cabbage|spinach|lettuce|cucumber|pepper|peppers|broccoli|cauliflower|butternut|pumpkin|sweet potato|garlic|ginger|mushroom|mushrooms|coriander|parsley|salad)\b/i.test(n)) {
    return 'Fresh Produce';
  }

  if (c.includes('pet')) return 'Pet Care';
  if (c.includes('frozen')) return 'Frozen';
  if (c.includes('dairy') || c.includes('milk') || c.includes('egg')) return 'Milk, Dairy & Eggs';
  if (c.includes('breakfast') || c.includes('cereal') || c.includes('oats')) return 'Breakfast & Cereals';
  if (c.includes('bakery') || c.includes('bread')) return 'Bakery & Bread';
  if (c.includes('meat') || c.includes('poultry') || c.includes('seafood')) return 'Meat & Poultry';
  if (c.includes('produce') || c.includes('fruit') || c.includes('veg')) return 'Fresh Produce';
  if (c.includes('beverage') || c.includes('drink')) return 'Beverages';
  if (c.includes('snack') || c.includes('sweet') || c.includes('chocolate') || c.includes('chip')) return 'Snacks & Treats';
  if (c.includes('household') || c.includes('cleaning')) return 'Household & Cleaning';
  if (c.includes('baby')) return 'Baby Care';
  if (c.includes('personal') || c.includes('beauty') || c.includes('hygiene') || c.includes('health')) return 'Personal Care';
  return 'Pantry Staples';
}

export function normalizeCategory(cat: string, productName = ''): string {
  return classifyProductAisle(productName, cat);
}

export function isProductAgeRestricted(product: Product): boolean {
  const name = (product.name || '').toLowerCase();
  if (NON_ALCOHOLIC_RE.test(name)) {
    return false;
  }
  return ALCOHOL_NAME_RE.test(name);
}

export function matchesDietary(product: Product, tag: DietaryFilter): boolean {
  const text = `${product.name} ${product.category}`.toLowerCase();
  const aisle = classifyProductAisle(product.name, product.category);

  if (['Household & Cleaning', 'Personal Care', 'Pet Care', 'Baby Care', 'Liquor'].includes(aisle)) {
    return false;
  }

  if (tag === 'Halaal') {
    if (isProductAgeRestricted(product)) return false;
    if (/\b(pork|bacon|ham|gammon|lard|gelatine|gelatin|salami|pepperoni|ribs|wine|beer|rum|brandy|liqueur)\b/i.test(text)) {
      return false;
    }
    return true;
  }

  if (tag === 'Vegan') {
    if (aisle === 'Milk, Dairy & Eggs' || aisle === 'Meat & Poultry') return false;
    if (/\b(milk|cheese|cheddar|gouda|mozzarella|feta|butter|ghee|whey|casein|lactose|yoghurt|yogurt|amasi|maas|cream|custard|ice cream|magnum|egg|eggs|mayonnaise|honey|meat|beef|chicken|lamb|mutton|pork|bacon|ham|gammon|boerewors|wors|sausage|vienna|polony|biltong|droewors|fish|hake|salmon|tuna|pilchards|sardines|prawns|gelatine|gelatin|lard)\b/i.test(text)) {
      return false;
    }
    return true;
  }

  if (tag === 'Gluten-Free') {
    if (aisle === 'Bakery & Bread') return false;
    if (/\b(bread|loaf|rolls|buns|pita|wraps|tortilla|croissant|muffins|scones|cake|cakes|tart|flour|wheat|wholewheat|weet-?bix|corn ?flakes|cereal|oats|muesli|granola|pronutro|maltabella|biscuit|biscuits|oreo|rusks|crackers|pasta|spaghetti|macaroni|penne|noodles|couscous|semolina|barley|rye|malt|soy sauce|beer|lager|pies|samoosas|crumbed|battered)\b/i.test(text)) {
      return false;
    }
    return true;
  }

  return true;
}