import fs from 'fs';
import path from 'path';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'catalog-shards';
const SHARDS_DIR = path.join(process.cwd(), 'public', 'catalogs');

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${SERVICE_KEY}`,
  apikey: SERVICE_KEY
};

async function ensureBucket() {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/bucket/${BUCKET}`, { headers });
  if (res.ok) return;
  const createRes = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
  });
  if (!createRes.ok) {
    throw new Error(`Failed to create bucket ${BUCKET}: ${await createRes.text()}`);
  }
  console.log(`✓ Created public Supabase bucket: ${BUCKET}`);
}

async function uploadJsonFile(fileName, contentBuffer) {
  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeURIComponent(fileName)}`;
  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'max-age=300',
      'x-upsert': 'true'
    },
    body: contentBuffer
  });
  if (!res.ok) {
    throw new Error(`Upload failed for ${fileName}: ${res.status} ${await res.text()}`);
  }
}

function sanitizeShardItems(items) {
  if (!Array.isArray(items)) return [];
  const validItems = [];
  for (const p of items) {
    if (!p || !p.name || !Array.isArray(p.prices)) continue;
    const validPrices = p.prices.filter(
      (pr) => pr && pr.storeId && !pr.isEstimated && Number(pr.price) > 0
    );
    if (validPrices.length === 0) continue;
    validItems.push(
      validPrices.length === p.prices.length ? p : { ...p, prices: validPrices }
    );
  }
  return validItems;
}

async function main() {
  const manifestPath = path.join(SHARDS_DIR, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('manifest.json not found. Run normalize_categories.mjs first.');
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.publishedAt = new Date().toISOString();
  manifest.version = Date.now();
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  await ensureBucket();

  const files = fs.readdirSync(SHARDS_DIR).filter((f) => f.endsWith('.json'));
  let uploaded = 0;
  let totalPublishedItems = 0;

  for (const file of files) {
    const fullPath = path.join(SHARDS_DIR, file);
    const raw = fs.readFileSync(fullPath);
    if (file !== 'manifest.json') {
      const items = JSON.parse(raw.toString('utf8'));
      const validItems = sanitizeShardItems(items);
      totalPublishedItems += validItems.length;
      await uploadJsonFile(file, Buffer.from(JSON.stringify(validItems)));
    } else {
      await uploadJsonFile(file, raw);
    }
    uploaded++;
  }

  console.log(`✓ Published ${uploaded} live catalog files (${totalPublishedItems} SKUs) to ${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/manifest.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
