import { spawnSync } from 'child_process';
import fs from 'fs';

const STORES = ['woolworths', 'spar', 'foodlovers', 'boxer', 'checkers', 'shoprite'];
const startTime = Date.now();

console.log('==============================================================');
console.log(' CHUSE OVERNIGHT 7-STORE FULL-CATALOG HARVEST & MATCHER');
console.log(' Started:', new Date().toLocaleString('en-ZA'));
console.log('==============================================================\n');

for (const store of STORES) {
  const t0 = Date.now();
  console.log(`\n>>> [${new Date().toLocaleTimeString('en-ZA')}] Starting full extraction: ${store.toUpperCase()} <<<`);
  const res = spawnSync(process.execPath, ['scripts/crawl_competitor.mjs', store], {
    stdio: 'inherit',
    env: { ...process.env, HEADLESS: '1' }
  });
  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  console.log(`>>> Finished ${store.toUpperCase()} in ${mins} min (exit code: ${res.status}) <<<`);

  // Run incremental merge after each store so progress is always saved to public/catalog.json
  spawnSync(process.execPath, ['scripts/merge_store_catalogs.mjs'], { stdio: 'inherit' });
}

const totalHrs = ((Date.now() - startTime) / 3600000).toFixed(2);
console.log('\n==============================================================');
console.log(` OVERNIGHT HARVEST COMPLETE in ${totalHrs} hours!`);
console.log('==============================================================');
