import fs from 'fs';
import path from 'path';

const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');
const PUB_CATALOG_PATH = path.join(process.cwd(), 'public', 'catalog.json');
const SYNCED_CATALOG_PATH = path.join(process.cwd(), 'synced_products.json');
const SHARDS_DIR = path.join(process.cwd(), 'public', 'catalogs');

const ALCOHOL_NAME_RE =
  /\b(beer|lager|cider|wine|ros[eé]\s+wine|blush\s+wine|gin|brandy|whisky|whiskey|vodka|champagne|mcc|liqueur|cognac|shiraz|pinotage|merlot|sauvignon|chardonnay|cabernet|chenin|tequila|rum|spirit cooler|brutal fruit|savanna|hunter'?s\s+(dry|gold|export|chilled)|castle lite|black label|heineken|amstel|stella artois|flying fish|bernini|smirnoff|klipdrift|richelieu|viceroy|johnnie walker|jack daniel|jameson|captain morgan|gordon'?s|tanqueray|amarula|jagermeister|j[aä]germeister|4th street|nederburg|drostdy|namaqua|robertson winery|four cousins|tall horse|kwv)\b/i;

const NON_ALCOHOLIC_RE =
  /\b(doll|toy|toys|action figure|playset|plush|lego|puzzle|hair serum|anti-frizz|hair colour|hair color|hair removal|veet|vinegar|ginger[- ]?beer|root[- ]?beer|non[- ]?alcoholic|alcohol[- ]?free|0\.0%|zero alcohol|dairy milk|chocolate|sweet|sweets|wine gums|wine cups|wine glass|champagne glass|tumbler|goblet|flute|jug|glassware|crystal|candy|fizz|soda|cola|oros|cordial|tonic|juice|cooldrink|cold drink|ice cream|rum\s*&?\s*raisin|fruit cake|brandy cake|brandy pudding|pudding|sushi|soap|hand wash|fragrance|turkish delight)\b/i;

function classifyProductAisle(name, rawCategory = '') {
  const n = (name || '').trim().toLowerCase();
  const c = (rawCategory || '').trim().toLowerCase();

  if (/\b(dog food|cat food|puppy|kitten|pet food|pedigree|whiskas|husky|bobtail|montego|eukanuba|cat litter|bird seed|rabbit pellets)\b/i.test(n)) return 'Pet Care';
  if (/\b(nappies|nappy|diapers|huggies|pampers|baby wipes|infant formula|nan optipro|lactogen|s-?26|purity baby|cerelac|baby food|baby lotion|baby shampoo)\b/i.test(n)) return 'Baby Care';
  if (/\b(hair serum|anti-frizz|hair colour|hair color|hair removal|veet|fem rose|wax strips|depilatory|roll[- ]?on|anti[- ]?perspirant|deodorant|shield|nivea|dove|rexona|vaseline|body lotion|hand ?wash|body wash|shower gel|soap bar|luxury soap|vinolia|shampoo|conditioner|toothpaste|colgate|aquafresh|toothbrush|mouthwash|razor|shaving|sanitary|pads|tampons|always|kotex|lip balm|sunscreen|face wash)\b/i.test(n)) return 'Personal Care';
  if (/\b(doll|toy|toys|playset|champagne glass|wine glass|tumbler|goblet|flute|crystal|wine cups|jug|toilet paper|toilet tissue|bathroom tissue|2[- ]?ply|1[- ]?ply|twinsaver|baby soft|dinu|kitchen towel|serviettes|dishwashing|sunlight liquid|handy andy|jik|bleach|domestos|washing powder|handwash powder|omo|ariel|surf|skip|maq|sta[- ]?soft|fabric softener|refuse bags|bin bags|air freshener|home fragrance|aer power|doom|insecticide|sponge|scourer|mop|broom)\b/i.test(n)) return 'Household & Cleaning';
  if (!NON_ALCOHOLIC_RE.test(n) && ALCOHOL_NAME_RE.test(n)) return 'Liquor';
  if (/\b(wine gums|maynards|turkish delight|dairy milk|chocolate|cadbury|kitkat|kit kat|bar one|lunch bar|ps bar|tex|aero|smarties|jelly tots|sweets|candy|lollipop|toffee|fudge|spokies|chips|simba|lays|lay's|doritos|niknaks|nik naks|flings|ghost pops|popcorn|biscuits|oreo|tennis biscuits|eet-sum-mor|romany creams|marie biscuits|rusks|ouma|pretzels|biltong|droewors|peanuts|cashews|trail mix)\b/i.test(n)) return 'Snacks & Treats';
  if (/\b(frozen|ice cream|country fresh|countryfresh|magnum|cornetto|olas|gino ginelli|mcain|mccain|oven chips|french fries|fish fingers|baby hake|sea harvest|irvin & johnson|i&j|frozen peas|frozen veg|frozen mixed|frozen chicken|iqf|braai pack frozen|samoosas|spring rolls|frozen pizza)\b/i.test(n)) return 'Frozen';
  if (/\b(milk|clover|parmalat|long life|uht|full cream|low fat|fat free|cheese|cheddar|gouda|mozzarella|feta|cream cheese|cottage cheese|butter|rama|stork|flora|fat spread|margarine|yoghurt|yogurt|danone|nutriday|amasi|maas|cream|custard|ultramel|eggs|large eggs|extra large eggs)\b/i.test(n)) return 'Milk, Dairy & Eggs';
  if (/\b(corn ?flakes|weet-?bix|kellogg|bokomo|oats|jungle oats|muesli|granola|porridge|pronutro|maltabella|morvite|all[- ]?bran|rice krispies|coco pops|futurelife|peanut butter|black cat|yum yum|jam|marmalade|honey|syrup)\b/i.test(n)) return 'Breakfast & Cereals';
  if (/\b(bread|loaf|albany|sasko|blue ribbon|sunbake|brown bread|white bread|wholewheat|seed loaf|rolls|hotdog rolls|burger buns|pita|wraps|tortilla|croissant|muffins|scones|doughnuts|donuts|cake|cakes|fruit cake|pudding|cupcakes|swiss roll|tart)\b/i.test(n)) return 'Bakery & Bread';
  if (/\b(sushi|chicken|breast|thighs|drumsticks|wings|braai pack|beef|mince|steak|stewing beef|brisket|oxtail|lamb|mutton|pork|bacon|ham|gammon|boerewors|wors|sausage|vienna|viennas|polony|russian|burger patties|fish|hake|salmon|pilchards|lucky star|tuna|prawns)\b/i.test(n)) return 'Meat & Poultry';
  if (/\b(cordial|rose's|tonic|fitch & leedes|ginger[- ]?beer|drink-o-pop|oros|juice|liquifruit|ceres|rhodes juice|cooldrink|cold drink|coca[- ]?cola|coke|fanta|sprite|stoney|schweppes|sparletta|creme soda|iron brew|twizza|kingsley|energade|powerade|red bull|monster|switch|water|still water|sparkling water|bonaqa|valpre|aquelle|coffee|nescafe|ricoffy|jacobs|frisco|tea|rooibos|five roses|joko|lipton|iced tea|hot chocolate|milo)\b/i.test(n)) return 'Beverages';
  if (/\b(vinegar|rice|spekko|tastic|maize meal|ace|white star|iwisa|nyala|flour|snowflake|golden cloud|sugar|huletts|selati|cooking oil|sunflower oil|sunfoil|d'lite|excella|olive oil|pasta|spaghetti|macaroni|penne|noodles|2 minute|maggi|spices|aromat|rajah|robertsons|salt|pepper|sauce|tomato sauce|all gold|mayonnaise|crosse & blackwell|nola|chutney|mrs balls|mustard|baked beans|koo|canned|tomato paste|soup|stock cubes|knorr|bisto|yeast|baking powder)\b/i.test(n)) return 'Pantry Staples';
  if (/\b(apple|apples|banana|bananas|orange|oranges|naartjie|pear|pears|grape|grapes|strawberry|strawberries|blueberry|mango|avocado|avo|pineapple|watermelon|pawpaw|lemon|limes|potato|potatoes|onion|onions|tomato|tomatoes|carrot|carrots|cabbage|spinach|lettuce|cucumber|pepper|peppers|broccoli|cauliflower|butternut|pumpkin|sweet potato|garlic|ginger|mushroom|mushrooms|coriander|parsley|salad)\b/i.test(n)) return 'Fresh Produce';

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

const products = JSON.parse(fs.readFileSync(INITIAL_PATH, 'utf8'));
let reclassified = 0;

for (const p of products) {
  const nextCat = classifyProductAisle(p.name, p.category);
  if (p.category !== nextCat) {
    p.category = nextCat;
    reclassified++;
  }
  p.isAgeRestricted = nextCat === 'Liquor';
}

function copyAtomic(src, dest) {
  if (!fs.existsSync(path.dirname(dest))) return;
  try { if (fs.existsSync(dest)) fs.chmodSync(dest, 0o666); } catch {}
  const tmp = `${dest}.tmp`;
  fs.writeFileSync(tmp, fs.readFileSync(src));
  try { fs.unlinkSync(dest); } catch {}
  fs.renameSync(tmp, dest);
}

fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
copyAtomic(INITIAL_PATH, PUB_CATALOG_PATH);
copyAtomic(INITIAL_PATH, SYNCED_CATALOG_PATH);

fs.mkdirSync(SHARDS_DIR, { recursive: true });
for (const old of fs.readdirSync(SHARDS_DIR)) {
  if (old.endsWith('.json')) fs.unlinkSync(path.join(SHARDS_DIR, old));
}

const byCat = new Map();
for (const p of products) {
  if (!byCat.has(p.category)) byCat.set(p.category, []);
  byCat.get(p.category).push(p);
}

const manifest = { generatedAt: new Date().toISOString(), totalProducts: products.length, categories: {} };
for (const [cat, items] of byCat.entries()) {
  const slug = cat.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const filename = `${slug}.json`;
  fs.writeFileSync(path.join(SHARDS_DIR, filename), JSON.stringify(items));
  manifest.categories[cat] = { file: `/catalogs/${filename}`, count: items.length };
}
fs.writeFileSync(path.join(SHARDS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`✓ Normalized ${products.length} products (${reclassified} re-classified into exact aisles):`);
for (const [cat, info] of Object.entries(manifest.categories)) {
  console.log(`- ${cat.padEnd(28)} : ${info.count} SKUs`);
}
console.log(`✓ Wrote ${Object.keys(manifest.categories).length} mobile category shards + manifest.json to public/catalogs/`);