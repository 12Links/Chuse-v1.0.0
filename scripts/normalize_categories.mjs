import fs from 'fs';
import path from 'path';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const PUB_CATALOG_PATH = path.join(process.cwd(), 'public', 'catalog.json');
const SHARDS_DIR = path.join(process.cwd(), 'public', 'catalogs');

const CANONICAL_CATEGORIES = [
  'Fresh Fruit & Vegetables',
  'Meat, Poultry & Seafood',
  'Milk, Dairy & Eggs',
  'Bakery',
  'Food Cupboard',
  'Frozen Food',
  'Beverages',
  'Chocolates, Chips & Snacks',
  'Liquor',
  'Baby',
  'Personal Care & Health',
  'Household & Cleaning',
  'Pet Care',
  'Home & Outdoor'
];

const CATEGORY_RULES = [
  { cat: 'Liquor', rx: /\b(wine|whisky|whiskey|vodka|gin|brandy|rum|tequila|beer|lager|cider|seltzer|savanna|hunters|castle|black label|heineken|stella|merlot|cabernet|sauvignon|chenin|pinotage|champagne|prosecco|liqueur)\b/i },
  { cat: 'Baby', rx: /\b(baby|infant|nappies|diaper|pampers|huggies|purity|nan\b|lactogen|cerelac|pacifier|teething|baby wipes)\b/i },
  { cat: 'Pet Care', rx: /\b(dog food|cat food|pet|puppy|kitten|pedigree|whiskas|husky|montego|bobtail|cat litter|dog treat)\b/i },
  { cat: 'Meat, Poultry & Seafood', rx: /\b(beef|chicken|pork|lamb|mutton|wors|boerewors|mince|steak|fillet|drumstick|thigh|wings|bacon|ham|polony|vienna|russian|sausage|fish|hake|salmon|tuna|prawns|calamari|biltong|droewors)\b/i },
  { cat: 'Milk, Dairy & Eggs', rx: /\b(milk|yoghurt|yogurt|cheese|cheddar|gouda|mozzarella|butter|margarine|cream|custard|eggs\b|egg\b|amasi|maas|clover|parmalat|danone)\b/i },
  { cat: 'Bakery', rx: /\b(bread|rolls|buns|croissant|muffin|donut|doughnut|cake|tart|pie\b|rusks|ouma|scone|wrap|pita|naan|baguette|ciabatta|albany|sasko|blue ribbon)\b/i },
  { cat: 'Frozen Food', rx: /\b(frozen|ice cream|sorbet|lollies|magnum|cornetto|mccain|oven chips|fish fingers|frozen peas|frozen veg|frozen pizza)\b/i },
  { cat: 'Beverages', rx: /\b(juice|nectar|soda|cooldrink|coca-cola|coke|fanta|sprite|pepsi|energade|powerade|monster|red bull|coffee|nescafe|jacobs|ricoffy|tea\b|rooibos|five roses|joko|water|sparkling water|oros|concentrate)\b/i },
  { cat: 'Chocolates, Chips & Snacks', rx: /\b(chocolate|cadbury|lindt|beacon|bar one|kit kat|chips|crisps|simba|lays|doritos|nik naks|biscuit|oreo|tennis|romany creams|sweets|gummies|jelly tots|maynards|popcorn|peanuts|cashews|raisins|snack)\b/i },
  { cat: 'Fresh Fruit & Vegetables', rx: /\b(fresh\s+(fruit|veg|produce|herb|salad)|loose\s+(apple|banana|orange|tomato|potato|onion)|punnet|prepack|bagged\s+(potato|onion|orange|apple)|avocado|avo\b|broccoli|cauliflower|spinach|lettuce|cucumber|mushroom|watermelon|pineapple|naartjie|butternut|sweet\s+potato|cabbage|gem\s+squash)\b/i },
  { cat: 'Personal Care & Health', rx: /\b(shampoo|conditioner|soap|body wash|shower gel|lotion|moisturiser|deodorant|roll-on|perfume|cologne|toothpaste|colgate|toothbrush|mouthwash|razor|shaving|sanitary|pads|tampons|tissue|sunscreen|vitamin|panado|disprin|plaster|bandage|sanitizer)\b/i },
  { cat: 'Household & Cleaning', rx: /\b(detergent|washing powder|omo|skip|ariel|surf|sunlight|dishwashing|bleach|jik|domestos|handy andy|toilet paper|twinsaver|baby soft|bin bag|refuse bag|foil|cling wrap|ziploc|air freshener|insecticide|doom|candle|matches|battery|batteries|light bulb|mop|broom|sponge)\b/i },
  { cat: 'Home & Outdoor', rx: /\b(braai|charcoal|briquettes|firelighter|kettle|toaster|blender|iron\b|fan\b|heater|towel|pillow|blanket|duvet|mug|plate|bowl|cutlery|pot\b|pan\b|container|lunchbox|stationery|pen\b|notebook)\b/i }
];

function classifyProduct(product) {
  const name = String(product.name || '');
  const existing = String(product.category || '').trim();

  // Keep valid canonical category unless keyword strongly proves a specific department
  for (const rule of CATEGORY_RULES) {
    if (rule.rx.test(name)) return rule.cat;
  }
  if (CANONICAL_CATEGORIES.includes(existing)) return existing;
  return 'Food Cupboard';
}

function slugifyCategory(cat) {
  return cat.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const products = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
const counts = Object.fromEntries(CANONICAL_CATEGORIES.map((c) => [c, 0]));
const buckets = Object.fromEntries(CANONICAL_CATEGORIES.map((c) => [c, []]));

let reassigned = 0;
for (const p of products) {
  const cleanCat = classifyProduct(p);
  if (p.category !== cleanCat) reassigned++;
  p.category = cleanCat;
  counts[cleanCat]++;
  buckets[cleanCat].push(p);
}

fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
if (fs.existsSync(path.dirname(PUB_CATALOG_PATH))) {
  try { if (fs.existsSync(PUB_CATALOG_PATH)) fs.chmodSync(PUB_CATALOG_PATH, 0o666); } catch {}
  fs.copyFileSync(INITIAL_PATH, PUB_CATALOG_PATH);
}

// Write mobile category shards + manifest
fs.mkdirSync(SHARDS_DIR, { recursive: true });
const manifest = {
  generatedAt: new Date().toISOString(),
  totalProducts: products.length,
  categories: CANONICAL_CATEGORIES.map((cat) => {
    const slug = slugifyCategory(cat);
    const items = buckets[cat];
    fs.writeFileSync(path.join(SHARDS_DIR, `${slug}.json`), JSON.stringify(items));
    return { name: cat, slug, count: items.length, file: `/catalogs/${slug}.json` };
  })
};
fs.writeFileSync(path.join(SHARDS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`✓ Normalized ${products.length} products (${reassigned} re-classified into exact aisles):`);
for (const [cat, count] of Object.entries(counts)) {
  console.log(`  - ${cat.padEnd(28)} : ${count} SKUs`);
}
console.log(`✓ Wrote 14 mobile category shards + manifest.json to public/catalogs/`);

