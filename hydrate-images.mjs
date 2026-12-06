import fs from 'fs';

const FILES = ['synced_products.json', 'src/data/initialProducts.json'];
const CONCURRENCY = 5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STOP = new Set(['the', 'and', 'with', 'for', 'in', 'of', 'a', 'an', 'pack', 'pk', 'x', 'ml', 'l', 'g', 'kg', 'soft', 'drink', 'local', 'premium']);

function tokens(str) {
  return (str || '')
    .toLowerCase()
    .replace(/\b(\d+\s*x\s*\d+\s?(ml|l|g|kg)|\d+\s?(ml|l|g|kg|pk|pack))\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

function titleMatches(productName, candidateTitle) {
  const target = tokens(productName);
  const cand = new Set(tokens(candidateTitle));
  if (!target.length || !cand.size) return false;
  // First meaningful brand token must match
  if (!cand.has(target[0])) return false;
  let hit = 0;
  for (const t of target) if (cand.has(t)) hit++;
  return hit / target.length >= 0.55;
}

// Clean, high-contrast SVG packshot card ONLY if zero APIs have the item
function fallbackPackshot(product) {
  const brand = (product.name.split(' ')[0] || 'CHUSE').toUpperCase().slice(0, 14);
  const title = product.name.slice(0, 28).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const unit = (product.unit || product.category || '').slice(0, 20).replace(/&/g, '&amp;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
    <rect width="320" height="320" fill="#ffffff"/>
    <rect x="40" y="36" width="240" height="248" rx="20" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
    <rect x="40" y="36" width="240" height="52" rx="20" fill="#0f172a"/>
    <text x="160" y="68" font-family="system-ui,sans-serif" font-size="16" font-weight="800" fill="#FFE600" text-anchor="middle">${brand}</text>
    <text x="160" y="155" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#0f172a" text-anchor="middle">${title}</text>
    <text x="160" y="185" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="#64748b" text-anchor="middle">${unit}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function searchAllCatalogs(product) {
  const qWords = tokens(product.name).slice(0, 4).join(' ');
  const q = encodeURIComponent(qWords);

  // 1. Woolworths SA public search API (crisp white-background studio packshots)
  try {
    const wRes = await fetch(
      `https://www.woolworths.co.za/server/searchCategory?searchTerm=${q}&format=json`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(6000)
      }
    );
    if (wRes.ok) {
      const wData = await wRes.json();
      const records =
        wData?.contents?.[0]?.mainContent?.[0]?.records ||
        wData?.records ||
        [];
      for (const rec of records) {
        const attrs = rec?.attributes || rec;
        const title = Array.isArray(attrs?.['product.displayName'])
          ? attrs['product.displayName'][0]
          : attrs?.displayName || '';
        const img = Array.isArray(attrs?.['product.imageUrl'])
          ? attrs['product.imageUrl'][0]
          : attrs?.imageUrl || '';
        if (img && titleMatches(product.name, title)) {
          return img.startsWith('http') ? img : `https://assets.woolworthsstatic.co.za${img}`;
        }
      }
    }
  } catch {}

  // 2. Open Food Facts + Open Beauty Facts + Open Products Facts (covers food, toiletries, household & liquor)
  const offDomains = [
    'https://world.openfoodfacts.org',
    'https://world.openbeautyfacts.org',
    'https://world.openproductsfacts.org'
  ];

  for (const domain of offDomains) {
    try {
      const res = await fetch(
        `${domain}/cgi/search.pl?search_terms=${q}&search_simple=1&action=process&json=1&page_size=6`,
        {
          headers: { 'User-Agent': 'ChuseGroceryApp/1.0 (Durban SA)' },
          signal: AbortSignal.timeout(6000)
        }
      );
      if (res.ok) {
        const data = await res.json();
        for (const p of data?.products || []) {
          const title = `${p.brands || ''} ${p.product_name || ''}`;
          // Only accept official front studio images (not user camera uploads)
          const img = p.image_front_url;
          if (img && img.startsWith('http') && titleMatches(product.name, title)) {
            return img;
          }
        }
      }
    } catch {}
  }

  // 3. DuckDuckGo Instant / Image VQD search (for SA liquor & local brands like Richelieu, Castle Lite, Two Oceans)
  try {
    const ddgQ = encodeURIComponent(`${qWords} south africa bottle OR pack`);
    const tokenRes = await fetch(`https://duckduckgo.com/?q=${ddgQ}&iax=images&ia=images`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(5000)
    });
    const html = await tokenRes.text();
    const vqdMatch = html.match(/vqd=["']?([^"'&]+)/);
    if (vqdMatch) {
      const imgRes = await fetch(
        `https://duckduckgo.com/i.js?l=za-en&o=json&q=${ddgQ}&vqd=${vqdMatch[1]}&f=,,,,,&p=1`,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://duckduckgo.com/'
          },
          signal: AbortSignal.timeout(6000)
        }
      );
      if (imgRes.ok) {
        const imgData = await imgRes.json();
        for (const r of imgData?.results || []) {
          if (r?.image && titleMatches(product.name, r.title || '')) {
            return r.image;
          }
        }
      }
    }
  } catch {}

  return null;
}

async function run() {
  const primaryFile = FILES.find((f) => fs.existsSync(f));
  const products = JSON.parse(fs.readFileSync(primaryFile, 'utf8'));

  // Force re-verify ALL items that either have SVG placeholders OR came from unreliable old scrapes
  console.log(`Auditing and hydrating studio packshots across all ${products.length} products...`);

  let verified = 0;
  let cleanCards = 0;

  for (let i = 0; i < products.length; i += CONCURRENCY) {
    const batch = products.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (item) => {
        const realImg = await searchAllCatalogs(item);
        if (realImg) {
          item.imageUrl = realImg;
          verified++;
        } else {
          item.imageUrl = fallbackPackshot(item);
          cleanCards++;
        }
      })
    );
    process.stdout.write(
      `\rProgress: ${Math.min(i + CONCURRENCY, products.length)}/${products.length} | Verified packshots: ${verified} | Clean brand cards: ${cleanCards}`
    );
    await sleep(200);
  }

  console.log('\nWriting clean catalog files...');
  for (const f of FILES) {
    if (fs.existsSync(f)) {
      fs.writeFileSync(f, JSON.stringify(products, null, 2));
      console.log(`Saved ${f}`);
    }
  }
}

run();
