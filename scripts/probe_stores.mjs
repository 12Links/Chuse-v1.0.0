import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function probeStore(name, url, linkFilter) {
  console.log(`\n================ PROBE: ${name} ================`);
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: false, // Visible Edge bypasses Cloudflare/Akamai bot blocks
    args: ['--disable-blink-features=AutomationControlled']
  });
  const context = await browser.newContext({
    geolocation: { latitude: -29.8505, longitude: 30.9355 }, // The Pavilion, Westville, Durban
    permissions: ['geolocation'],
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();

  const jsonApis = new Set();
  page.on('response', (res) => {
    const ct = res.headers()['content-type'] || '';
    if (ct.includes('application/json') && !res.url().includes('google') && !res.url().includes('analytics')) {
      jsonApis.add(`${res.status()} ${res.url().slice(0, 110)}`);
    }
  });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(4500);

  const title = await page.title();
  console.log('Page Title:', title);

  const links = await page.evaluate((filter) => {
    return Array.from(document.querySelectorAll('a[href]'))
      .map((a) => ({ text: (a.textContent || '').trim().replace(/\s+/g, ' '), href: a.href }))
      .filter((x) => x.href.includes(filter) && x.text.length > 2 && x.text.length < 45)
      .slice(0, 20);
  }, linkFilter);

  console.log('Sample Live Category Links:', links);
  console.log('Captured JSON Endpoints:', Array.from(jsonApis).slice(0, 12));

  await browser.close();
}

(async () => {
  await probeStore('CHECKERS', 'https://www.checkers.co.za', 'checkers.co.za/');
  await probeStore('WOOLWORTHS', 'https://www.woolworths.co.za/cat/Food/_/N-1z13sk5', 'woolworths.co.za/');
})();
