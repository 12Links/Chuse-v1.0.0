import fs from 'fs';
import path from 'path';

const SYNCED_PATH = path.join(process.cwd(), 'synced_products.json');
const INITIAL_PATH = path.join(process.cwd(), 'src', 'data', 'initialProducts.json');

// Verified, distinct studio photography matched by specific SKU keywords (ordered specific -> general)
const SKU_IMAGE_RULES = [
  // Dairy & Eggs
  { match: /\bmilk\b/i, url: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=480&auto=format&fit=crop&q=85' },
  { match: /\begg/i, url: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=480&auto=format&fit=crop&q=85' },
  { match: /\bbutter\b/i, url: 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=480&auto=format&fit=crop&q=85' },
  { match: /\bmargarine\b|\bspread\b/i, url: 'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=480&auto=format&fit=crop&q=85' },
  { match: /\bcream cheese\b/i, url: 'https://images.unsplash.com/photo-1624806992066-5ffcf7ca186b?w=480&auto=format&fit=crop&q=85' },
  { match: /\bcheese\b|\bcheddar\b|\bgouda\b/i, url: 'https://images.unsplash.com/photo-1618164436241-4473940d1f5c?w=480&auto=format&fit=crop&q=85' },
  { match: /\bcustard\b/i, url: 'https://images.unsplash.com/photo-1541658016709-82535e94bc69?w=480&auto=format&fit=crop&q=85' },
  { match: /\byoghurt\b|\byogurt\b/i, url: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=480&auto=format&fit=crop&q=85' },

  // Bakery
  { match: /\bbrown bread\b|\bwholewheat\b|\bseed/i, url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=480&auto=format&fit=crop&q=85' },
  { match: /\bwhite bread\b|\bbread\b/i, url: 'https://images.unsplash.com/photo-1598373182133-52452f7691ef?w=480&auto=format&fit=crop&q=85' },
  { match: /\broll|\bbun/i, url: 'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?w=480&auto=format&fit=crop&q=85' },

  // Pantry & Staples
  { match: /\brice\b/i, url: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=480&auto=format&fit=crop&q=85' },
  { match: /\bmaize meal\b|\bmealie\b|\bpap\b/i, url: 'https://images.unsplash.com/photo-1603048297172-c92544798d5a?w=480&auto=format&fit=crop&q=85' },
  { match: /\bflour\b/i, url: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=480&auto=format&fit=crop&q=85' },
  { match: /\bbrown sugar\b/i, url: 'https://images.unsplash.com/photo-1622484212850-eb596d769edc?w=480&auto=format&fit=crop&q=85' },
  { match: /\bsugar\b/i, url: 'https://images.unsplash.com/photo-1581798459219-318e76aecc7b?w=480&auto=format&fit=crop&q=85' },
  { match: /\boil\b|\bsunflower\b|\bcanola\b|\bolive\b/i, url: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=480&auto=format&fit=crop&q=85' },
  { match: /\bmacaroni\b|\bspaghetti\b|\bpasta\b/i, url: 'https://images.unsplash.com/photo-1551462147-ff29053bfc14?w=480&auto=format&fit=crop&q=85' },
  { match: /\bnoodle/i, url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=480&auto=format&fit=crop&q=85' },
  { match: /\bbeans\b|\bchakalaka\b|\bsweetcorn\b/i, url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=480&auto=format&fit=crop&q=85' },
  { match: /\bpilchard|\btuna\b|\bsardine|\bfish\b/i, url: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=480&auto=format&fit=crop&q=85' },
  { match: /\btomato sauce\b|\bketchup\b|\bchutney\b|\bperi-peri\b/i, url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=480&auto=format&fit=crop&q=85' },
  { match: /\bmayonnaise\b|\bmayo\b/i, url: 'https://images.unsplash.com/photo-1621939514649-280e2ee25f60?w=480&auto=format&fit=crop&q=85' },
  { match: /\bpeanut butter\b/i, url: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=480&auto=format&fit=crop&q=85' },
  { match: /\bsalt\b|\bspice\b|\baromat\b|\bsoup\b/i, url: 'https://images.unsplash.com/photo-1532336414038-cf19250c5757?w=480&auto=format&fit=crop&q=85' },

  // Breakfast & Beverages
  { match: /\boats\b|\bporridge\b/i, url: 'https://images.unsplash.com/photo-1517673132405-a56a62b18caf?w=480&auto=format&fit=crop&q=85' },
  { match: /\bcereal\b|\bweet-bix\b|\bcorn flakes\b|\bpronutro\b|\bkrispies\b/i, url: 'https://images.unsplash.com/photo-1521483451569-e33803c0330c?w=480&auto=format&fit=crop&q=85' },
  { match: /\bcoffee\b|\bricoffy\b|\bjacobs\b|\bnescaf/i, url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=480&auto=format&fit=crop&q=85' },
  { match: /\btea\b|\brooibos\b/i, url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?w=480&auto=format&fit=crop&q=85' },
  { match: /\bwater\b/i, url: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=480&auto=format&fit=crop&q=85' },
  { match: /\bjuice\b|\boros\b|\bsquash\b/i, url: 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=480&auto=format&fit=crop&q=85' },
  { match: /\bcola\b|\bsprite\b|\bfanta\b|\bsoda\b|\bginger beer\b|\bsoft drink\b/i, url: 'https://images.unsplash.com/photo-1581006852262-e4307cf6283a?w=480&auto=format&fit=crop&q=85' },

  // Meat & Fresh Produce
  { match: /\bchicken\b|\bpoultry\b/i, url: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=480&auto=format&fit=crop&q=85' },
  { match: /\bbeef\b|\bsteak\b|\bmince\b|\bboerewors\b|\bvienna|\bsausage\b|\blamb\b|\bpork\b/i, url: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=480&auto=format&fit=crop&q=85' },
  { match: /\bpotato|\bonion|\btomato\b|\bcarrot|\bapple|\bbanana|\borange|\bavocado|\bproduce\b/i, url: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=480&auto=format&fit=crop&q=85' },

  // Snacks, Household, Personal & Baby
  { match: /\bchips\b|\bsnack\b|\bnik naks\b|\bchocolate\b|\bbiscuit/i, url: 'https://images.unsplash.com/photo-1582293041079-7814c2f12063?w=480&auto=format&fit=crop&q=85' },
  { match: /\bdetergent\b|\bwashing\b|\bbleach\b|\bclean|\bdish\b|\bhousehold\b|\btoilet\b/i, url: 'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=480&auto=format&fit=crop&q=85' },
  { match: /\btoothpaste\b|\bsoap\b|\bshampoo\b|\bdeodorant\b|\blotion\b|\bpersonal\b/i, url: 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=480&auto=format&fit=crop&q=85' },
  { match: /\bbaby\b|\bnapp|\bdiaper|\bwipes\b/i, url: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=480&auto=format&fit=crop&q=85' }
];

const DEFAULT_GROCERY_IMG = 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=480&auto=format&fit=crop&q=85';

const products = JSON.parse(fs.readFileSync(SYNCED_PATH, 'utf-8'));
let matchedCount = 0;

for (const p of products) {
  const haystack = `${p.name} ${p.category || ''}`;
  const rule = SKU_IMAGE_RULES.find((r) => r.match.test(haystack));
  p.imageUrl = rule ? rule.url : DEFAULT_GROCERY_IMG;
  if (rule) matchedCount++;
}

fs.writeFileSync(SYNCED_PATH, JSON.stringify(products, null, 2));
fs.writeFileSync(INITIAL_PATH, JSON.stringify(products, null, 2));
console.log(`✓ Mapped ${matchedCount} / ${products.length} products to item-specific studio photos.`);
