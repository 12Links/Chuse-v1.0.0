import fs from 'fs';

const SECTIONS = [
  { id: 'weekend-liquor', title: 'Weekend liquor deals', category: 'Liquor', isAgeRestricted: true, items: [
    { name: 'Richelieu Brandy 750ml', price: 199.99, reg: 239.99, promo: 'Smart Shopper: Save R40', search: 'Richelieu Brandy' },
    { name: 'Castle Lite Premium Lager Beer 6 x 330ml', price: 99.99, reg: 114.99, promo: '3 For R200.00', search: 'Castle Lite' },
    { name: 'Tanqueray London Dry Gin 750ml', price: 269.99, reg: 329.99, promo: 'Smart Shopper: Save R60', search: 'Tanqueray Gin' },
    { name: 'Pongracz Brut Methode Cap Classique 750ml', price: 184.99, reg: 229.99, promo: 'Smart Shopper: Save R45', search: 'Pongracz' },
    { name: 'Nederburg Baronne 750ml', price: 99.99, reg: 119.99, promo: '2 For R150.00', search: 'Nederburg Baronne' },
    { name: 'Extreme Guarana Can 4 x 440ml', price: 109.99, reg: 129.99, promo: '2 For R180.00', search: 'Extreme Guarana' },
    { name: 'Johnnie Walker Black Label 12yo Whisky 750ml', price: 379.99, reg: 419.99, promo: 'Combo For R379.99', search: 'Johnnie Walker Black' },
    { name: 'Bernini Mimosa Can 6 x 300ml', price: 109.99, reg: 129.99, promo: '2 For R175.00', search: 'Bernini' },
    { name: 'Two Oceans Sauvignon Blanc 3L', price: 149.99, reg: 189.99, promo: 'Smart Shopper: Save R40', search: 'Two Oceans' },
    { name: 'Carling Black Label Local Beer 6 x 330ml', price: 99.99, reg: 114.99, promo: '2 For R160.00', search: 'Carling Black Label' }
  ]},
  { id: 'in-season', title: 'Saving now in season deals', category: 'Pantry', items: [
    { name: 'Colgate Triple Action Multibenefit Toothpaste 100ml', price: 26.99, reg: 32.99, promo: '2 For R34.00', search: 'Colgate Triple Action' },
    { name: 'Coca-Cola Soft Drink 1.5L', price: 21.99, reg: 26.99, promo: '2 For R34.00', search: 'Coca-Cola 1.5L' },
    { name: 'Five Roses Tagless Tea Bags 100 Pack', price: 59.99, reg: 79.99, promo: 'Smart Shopper: Save R20', search: 'Five Roses Tea' },
    { name: 'Nestle Smarties Mini Bag 135g', price: 62.99, reg: 74.99, promo: '2 For R89.00', search: 'Nestle Smarties' },
    { name: 'Twinsaver Toilet Roll 1 Ply White 8 Pack', price: 39.99, reg: 59.99, promo: 'Smart Shopper: Save R20', search: 'Twinsaver' },
    { name: 'Husky Wet Homestyle Chicken & Veg Dog Food 775g', price: 41.99, reg: 49.99, promo: '3 For R99.00', search: 'Husky Dog Food' },
    { name: 'Clover Low Fat Smooth Strawberry Dairy Snack 6 x 100g', price: 25.99, reg: 31.99, promo: '2 For R35.00', search: 'Clover Dairy Snack' },
    { name: 'No Name Frozen Chicken Braaipack 5kg', price: 199.99, reg: 244.99, promo: 'Smart Shopper: Save R45', search: 'Chicken Braaipack' }
  ]},
  { id: 'everyday-fresh', title: 'Pick n Pay everyday fresh deals', category: 'Fresh Produce', items: [
    { name: 'PnP Crumbed Chicken Schnitzel 600g', price: 69.99, reg: 84.99, promo: '2 For R109.99', search: 'Chicken Schnitzel' },
    { name: 'PnP Full Cream Smooth Plain Yoghurt 1kg', price: 32.99, reg: 39.99, promo: 'Smart Shopper: Save R7', search: 'Plain Yoghurt 1kg' },
    { name: 'Lancewood Gouda Cheese 600g', price: 84.99, reg: 136.99, promo: 'Smart Shopper: Save R52', search: 'Lancewood Gouda' },
    { name: 'PnP Full Cream Maas 2kg', price: 32.99, reg: 36.99, promo: 'Smart Shopper: Save R4', search: 'Full Cream Maas' },
    { name: 'PnP Thick Cut Rib Eye Bacon 250g', price: 42.99, reg: 49.99, promo: 'Smart Shopper: Save R7', search: 'Streaky Bacon' },
    { name: 'PnP Beef & Pork Gametime Wors 720g', price: 74.99, reg: 89.99, promo: 'Combo For R70.00', search: 'Boerewors' }
  ]},
  { id: 'fresh-weekend', title: 'Fresh weekend deals', category: 'Bakery', items: [
    { name: 'PnP Hawaiian Pizza 450g', price: 84.99, reg: 99.99, promo: '2 For R125.00', search: 'Hawaiian Pizza' },
    { name: 'PnP Three Cheese Pizza 410g', price: 84.99, reg: 99.99, promo: '2 For R125.00', search: 'Three Cheese Pizza' },
    { name: 'PnP Margherita Pizza 390g', price: 79.99, reg: 94.99, promo: '2 For R125.00', search: 'Margherita Pizza' },
    { name: 'PnP Pepperoni Pizza 390g', price: 94.99, reg: 109.99, promo: '2 For R125.00', search: 'Pepperoni Pizza' },
    { name: 'PnP Coleslaw Salad 500g', price: 54.99, reg: 64.99, promo: 'Combo For R185.00', search: 'Coleslaw' },
    { name: 'PnP Beef Lasagne 1kg', price: 164.99, reg: 189.99, promo: 'Combo For R185.00', search: 'Beef Lasagne' }
  ]},
  { id: 'bread-eggs-milk', title: 'Bread, eggs & milk combo', category: 'Dairy & Eggs', items: [
    { name: 'Clover Full Cream Milk Fresh 2L', price: 29.99, reg: 34.99, promo: 'Combo For R49.99', search: 'Clover Full Cream Milk' },
    { name: 'PnP Full Cream Fresh Milk 2L', price: 31.99, reg: 34.99, promo: 'Save R3', search: 'Fresh Milk 2L' },
    { name: 'PnP Large Eggs 6 Pack', price: 22.99, reg: 26.99, promo: 'Combo For R49.99', search: 'Large Eggs' },
    { name: 'Blue Ribbon White Toaster Bread 700g', price: 20.99, reg: 23.99, promo: 'Combo For R49.99', search: 'Blue Ribbon White Bread' }
  ]},
  { id: 'wine-club', title: 'Exclusive wine club deals', category: 'Liquor', isAgeRestricted: true, items: [
    { name: 'Simonsig Kaapse Vonkel Brut 750ml', price: 219.99, reg: 269.99, promo: 'Wine Club : Save 20%', search: 'Simonsig Kaapse Vonkel' },
    { name: 'Du Toitskloof Pinotage Rose 750ml', price: 84.99, reg: 104.99, promo: 'Wine Club : Save 20%', search: 'Du Toitskloof' },
    { name: 'Jakkalsvlei Pinotage 750ml', price: 144.99, reg: 179.99, promo: 'Wine Club : Save 20%', search: 'Pinotage Wine' },
    { name: 'Vergelegen Mill Race 750ml', price: 159.99, reg: 199.99, promo: 'Wine Club : Save 20%', search: 'Vergelegen' },
    { name: 'President Camembert 125g', price: 49.99, reg: 59.99, promo: 'Smart Shopper: Save R10', search: 'President Camembert' }
  ]},
  { id: 'coffee-club', title: 'Exclusive coffee club deals', category: 'Beverages', items: [
    { name: 'Douwe Egberts Pure Gold Instant Coffee 95g', price: 119.99, reg: 139.99, promo: 'Coffee Club: R119.99', search: 'Douwe Egberts' },
    { name: 'Jacobs Kronung Instant Coffee 47.5g', price: 59.99, reg: 74.99, promo: 'Coffee Club: R59.99', search: 'Jacobs Kronung' },
    { name: 'Nescafe Ricoffy Box 3in1 18g', price: 26.99, reg: 32.99, promo: 'Coffee Club: R26.99', search: 'Ricoffy' },
    { name: 'Jacobs Ice Presso Latte 250ml', price: 29.99, reg: 34.99, promo: '5 For R100.00', search: 'Jacobs Ice Presso' },
    { name: 'House of Coffees Special Blend Beans 1kg', price: 349.99, reg: 399.99, promo: 'Coffee Club: R349.99', search: 'House of Coffees' }
  ]},
  { id: 'baby-club', title: 'Exclusive baby club deals', category: 'Baby', items: [
    { name: "Johnson's Cotton Touch Bath Wash 500ml", price: 73.99, reg: 114.99, promo: 'Baby Club : R73.99', search: 'Johnsons Baby Wash' },
    { name: 'Nestle Nestum Regular Stage 1 Baby Cereal 500g', price: 54.99, reg: 64.99, promo: 'Smart Shopper: Save R10', search: 'Nestle Nestum' },
    { name: "Johnson's Baby Shampoo 750ml", price: 69.99, reg: 104.99, promo: 'Baby Club : R69.99', search: 'Johnsons Baby Shampoo' },
    { name: 'Panado Peppermint Flavour Infant Pain & Fever Drops 20ml', price: 69.99, reg: 86.99, promo: 'Baby Club : R69.99', search: 'Panado Infant' }
  ]},
  { id: 'pet-club', title: 'Exclusive pet club deals', category: 'Pet Care', items: [
    { name: 'Whiskas Multipack Fish In Jelly 12x85g', price: 179.99, reg: 219.99, promo: '2 For R260.00', search: 'Whiskas' },
    { name: 'Bob Martin Traditional Cat Litter 5kg', price: 64.99, reg: 69.99, promo: 'Web Deal: R64.99', search: 'Bob Martin Cat Litter' },
    { name: 'Felix Adult Cat Food With Salmon in Jelly 85g', price: 16.99, reg: 19.99, promo: '4 For R50.00', search: 'Felix Cat Food' },
    { name: 'Pamper Fine Cuts Multipack Jelly 12 x 85g', price: 149.99, reg: 179.99, promo: '2 For R230.00', search: 'Pamper Cat Food' }
  ]},
  { id: 'health-beauty', title: 'Health & beauty deals', category: 'Personal Care', items: [
    { name: 'Dove Baby Body Wash Rich Moisture 400ml', price: 99.99, reg: 124.99, promo: 'Save 20%', search: 'Dove Body Wash' },
    { name: 'Deep Heat Spray 150ml', price: 162.99, reg: 199.99, promo: 'Save 20%', search: 'Deep Heat' },
    { name: 'Centrum Multivitamin for Women 30 Tablet', price: 219.99, reg: 274.99, promo: 'Save 20%', search: 'Centrum' },
    { name: 'Always Maxi Plus Duo 20 Pack', price: 61.99, reg: 74.99, promo: '5 For R175.00', search: 'Always Maxi' },
    { name: 'Cantu Shea Butter Leave In Conditioner 453g', price: 179.99, reg: 224.99, promo: 'Save 20%', search: 'Cantu Shea Butter' }
  ]}
];

const stores = ['checkers', 'woolworths', 'pnp', 'shoprite', 'foodlovers', 'boxer', 'spar'];
const mult = { checkers: 1.02, woolworths: 1.12, pnp: 1.0, shoprite: 0.99, foodlovers: 1.04, boxer: 0.97, spar: 1.03 };

async function fetchOffImage(query) {
  try {
    const url = `https://za.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=5`;
    const res = await fetch(url, { headers: { 'User-Agent': 'ChuseZA/1.0 (https://chuse.co.za)' } });
    if (!res.ok) return '';
    const json = await res.json();
    const hit = (json.products || []).find(p => p.image_front_url || p.image_url);
    return hit ? (hit.image_front_url || hit.image_url) : '';
  } catch {
    return '';
  }
}

const files = ['synced_products.json', 'src/data/initialProducts.json'];
const baseItems = JSON.parse(fs.readFileSync(files[0], 'utf8')).filter(p => !p.id.startsWith('prod-pnp-'));
const curated = [];

for (const sec of SECTIONS) {
  for (const item of sec.items) {
    const offImg = await fetchOffImage(item.search);
    const id = `prod-pnp-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 38)}`;
    const is18 = Boolean(sec.isAgeRestricted || /\b(liquor|beer|lager|cider|wine|gin|brandy|whisky|vodka|champagne|mcc|liqueur|cognac|shiraz|pinotage|merlot|sauvignon|chardonnay|bernini|savanna)\b/i.test(item.name));
    curated.push({
      id,
      name: item.name,
      category: is18 ? 'Liquor' : sec.category,
      unit: (item.name.match(/(\d+(?:\.\d+)?\s*(?:ml|l|g|kg|pack))\b/i) || ['', '1 ea'])[1],
      isPopular: true,
      isAgeRestricted: is18,
      pnpSection: sec.id,
      imageUrl: offImg || '',
      prices: stores.map(sid => ({
        storeId: sid,
        price: sid === 'pnp' ? item.price : Number((item.price * mult[sid]).toFixed(2)),
        onSpecial: sid === 'pnp',
        specialDetail: sid === 'pnp' ? item.promo : '',
        inStock: true
      }))
    });
  }
}

// Also upgrade missing images on baseItems via Open Food Facts SA
let upgradedBase = 0;
for (const prod of baseItems.slice(0, 80)) {
  if (!prod.imageUrl || prod.imageUrl.includes('unsplash.com') || prod.imageUrl.includes('placehold.co')) {
    const img = await fetchOffImage(prod.name);
    if (img) {
      prod.imageUrl = img;
      upgradedBase++;
    }
  }
}

const merged = [...curated, ...baseItems];
for (const f of files) {
  if (fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(merged, null, 2));
}
console.log(`Hydrated ${curated.length} PnP section items (${curated.filter(c => c.imageUrl).length} with real packshots) + upgraded ${upgradedBase} base images!`);