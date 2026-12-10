import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

(async () => {
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: false
  });
  const context = await browser.newContext({
    geolocation: { latitude: -29.8505, longitude: 30.9355 }, // The Pavilion, Westville, Durban
    permissions: ['geolocation'],
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();

  // 1. Land on Checkers homepage first so session initializes cleanly
  console.log('--- CHECKERS HOMEPAGE -> GROCERIES ---');
  await page.goto('https://www.checkers.co.za/', { waitUntil: 'commit', timeout: 45000 });
  await page.waitForTimeout(4000);
  await page.goto('https://www.checkers.co.za/merchandised-page/groceries-68b04480dd8842bbbdbf24ce', {
    waitUntil: 'commit',
    timeout: 45000
  });
  await page.waitForTimeout(4500);
  console.log('Checkers Groceries Title:', await page.title());

  // 2. Inspect Woolworths getleftNav structure
  console.log('\n--- WOOLWORTHS FOOD NAV ---');
  page.on('response', async (res) => {
    if (res.url().includes('/server/getleftNav')) {
      try {
        const j = await res.json();
        console.log('Woolworths getleftNav keys:', Object.keys(j));
      } catch {}
    }
  });
  await page.goto('https://www.woolworths.co.za/cat/Food/_/N-1z13sk5', {
    waitUntil: 'commit',
    timeout: 45000
  });
  await page.waitForTimeout(4500);
  console.log('Woolworths Food Title:', await page.title());

  await browser.close();
})();
