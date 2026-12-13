import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const FROM_EMAIL = (process.env.ALERT_FROM_EMAIL || '').trim() || 'Chuse Price Alerts <noreply@alerts.12links.co.za>';
const APP_URL = ((process.env.APP_URL || '').trim() || 'https://chuse-chi.vercel.app').replace(/\/$/, '');

const STORE_LABELS = {
  checkers: 'Checkers',
  woolworths: 'Woolworths',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  spar: 'SPAR',
  foodlovers: "Food Lover's Market",
  boxer: 'Boxer Superstores',
};

export function getLowestOffer(product) {
  if (!product || !product.prices) return null;
  let best = null;

  if (Array.isArray(product.prices)) {
    for (const entry of product.prices) {
      if (!entry || entry.inStock === false) continue;
      const storeId = String(entry.storeId || '').trim();
      const price = Number(entry.price);
      if (!storeId || !Number.isFinite(price) || price <= 0) continue;
      if (!best || price < best.price) {
        best = {
          storeId,
          storeName: STORE_LABELS[storeId] || storeId,
          price,
          promoBadge:
            entry.promoType ||
            entry.promoBadge ||
            (entry.onSpecial ? entry.specialDetail : '') ||
            entry.promoDetail ||
            '',
        };
      }
    }
    return best;
  }

  for (const [storeId, entry] of Object.entries(product.prices)) {
    if (entry && typeof entry === 'object' && entry.inStock === false) continue;
    const price = typeof entry === 'number' ? entry : Number(entry?.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    if (!best || price < best.price) {
      best = {
        storeId,
        storeName: STORE_LABELS[storeId] || storeId,
        price,
        promoBadge:
          typeof entry === 'object'
            ? entry?.promoType || entry?.promoBadge || entry?.specialDetail || entry?.promoDetail || ''
            : '',
      };
    }
  }
  return best;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildDigestText(drops) {
  const totalSaved = drops.reduce((sum, d) => sum + Math.max(0, d.oldPrice - d.newPrice), 0);
  const lines = [
    `CHUSE - South Africa Grocery Price Watch`,
    `Price drop on ${drops.length} saved item(s) — Save R${totalSaved.toFixed(2)} today:`,
    ``,
    ...drops.map((d) => {
      const saved = Math.max(0, d.oldPrice - d.newPrice);
      return `• ${d.name}: R${d.newPrice.toFixed(2)} (was R${d.oldPrice.toFixed(2)}, save R${saved.toFixed(2)}) at ${d.storeName}`;
    }),
    ``,
    `Compare your basket split in Chuse: ${APP_URL}/lists`,
  ];
  return lines.join('\n');
}

export function buildDigestHtml(drops) {
  const totalSaved = drops.reduce((sum, d) => sum + Math.max(0, d.oldPrice - d.newPrice), 0);

  const rows = drops
    .map((d) => {
      const saved = Math.max(0, d.oldPrice - d.newPrice);
      const pct = d.oldPrice > 0 ? Math.round((saved / d.oldPrice) * 100) : 0;
      return `
      <tr>
        <td style="padding:14px 0;border-bottom:1px solid #f1f5f9;">
          <div style="font-weight:700;color:#0f172a;font-size:15px;line-height:1.35;">${escapeHtml(d.name)}</div>
          <div style="color:#475569;font-size:13px;margin-top:4px;">
            Lowest at <strong style="color:#0f172a;">${escapeHtml(d.storeName)}</strong>
            ${
              d.promoBadge
                ? `<span style="display:inline-block;background:#fef9c3;color:#854d0e;border:1px solid #fde047;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;margin-left:6px;">${escapeHtml(d.promoBadge)}</span>`
                : ''
            }
          </div>
          ${
            saved > 0
              ? `<div style="margin-top:5px;">
                  <span style="display:inline-block;background:#dcfce7;color:#15803d;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;">
                    Save R${saved.toFixed(2)}${pct > 0 ? ` (${pct}% OFF)` : ''}
                  </span>
                </div>`
              : ''
          }
        </td>
        <td style="padding:14px 0 14px 12px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap;vertical-align:top;">
          <div style="font-weight:800;color:#16a34a;font-size:17px;">R${d.newPrice.toFixed(2)}</div>
          <div style="color:#94a3b8;text-decoration:line-through;font-size:12px;margin-top:2px;">R${d.oldPrice.toFixed(2)}</div>
        </td>
      </tr>`;
    })
    .join('');

  return `
  <div style="background:#f8fafc;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:#0f172a;padding:20px 24px;display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:22px;font-weight:900;letter-spacing:-0.5px;color:#ffffff;">chuse<span style="color:#FFE600;">.</span></span>
        <span style="font-size:12px;color:#cbd5e1;font-weight:600;">South Africa Price Watch</span>
      </div>

      <div style="padding:24px;">
        <h2 style="font-size:19px;font-weight:800;color:#0f172a;margin:0 0 6px;">
          Price drop on ${drops.length} saved item${drops.length > 1 ? 's' : ''}
        </h2>
        <p style="font-size:14px;color:#475569;margin:0 0 18px;line-height:1.5;">
          Good news &mdash; we spotted lower supermarket prices on your watchlist this morning${
            totalSaved > 0 ? `, saving you <strong style="color:#15803d;">R${totalSaved.toFixed(2)}</strong>` : ''
          }:
        </p>

        <table style="width:100%;border-collapse:collapse;">${rows}</table>

        <div style="margin-top:24px;text-align:center;">
          <a href="${escapeHtml(APP_URL)}/lists" style="display:inline-block;background:#FFE600;color:#0f172a;font-weight:800;text-decoration:none;padding:13px 26px;border-radius:12px;font-size:14px;">
            Open My Watchlist &amp; Compare Stores
          </a>
        </div>

        <p style="font-size:11px;color:#94a3b8;margin-top:24px;line-height:1.5;text-align:center;">
          You received this alert because you saved these groceries in Chuse.<br/>
          Manage email alerts anytime in <strong>Account &amp; Settings</strong>.
        </p>
      </div>
    </div>
  </div>`;
}

async function main() {
  const args = process.argv.slice(2);
  const testEmailArg = args.find((a) => a.startsWith('--test-email='))?.split('=')[1];

  // Local preview mode: generates email_preview.html and optionally sends a real test email via Resend
  if (testEmailArg || args.includes('--preview')) {
    const sampleDrops = [
      {
        rowId: 'test-1',
        name: 'Ace Super Maize Meal 10kg',
        oldPrice: 119.99,
        newPrice: 99.99,
        storeName: 'Boxer Superstores',
        promoBadge: 'BOXER REWARDS',
      },
      {
        rowId: 'test-2',
        name: 'Clover Full Cream Fresh Milk 2L',
        oldPrice: 39.99,
        newPrice: 34.99,
        storeName: 'Pick n Pay',
        promoBadge: 'SMART SHOPPER',
      },
    ];
    const html = buildDigestHtml(sampleDrops);
    const previewPath = path.join(process.cwd(), 'scripts', 'email_preview.html');
    fs.writeFileSync(previewPath, html, 'utf8');
    console.log(`✓ Saved visual preview to ${previewPath}`);

    if (testEmailArg) {
      if (!RESEND_API_KEY) {
        console.error('Set RESEND_API_KEY in your environment first to send a live test email.');
        process.exit(1);
      }
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: [testEmailArg],
          subject: 'Price drops on 2 of your saved Chuse items (Save R25.00)',
          html,
          text: buildDigestText(sampleDrops),
        }),
      });
      if (!res.ok) {
        throw new Error(`Resend test failed (${res.status}): ${await res.text()}`);
      }
      console.log(`✓ Live test email sent to ${testEmailArg}!`);
    }
    return;
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !RESEND_API_KEY) {
    console.log('Skipping price-drop emails: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or RESEND_API_KEY not configured.');
    return;
  }

  const catalogPath = path.join(process.cwd(), 'public', 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const productMap = new Map(catalog.map((p) => [p.id, p]));

  const queryUrl = `${SUPABASE_URL}/rest/v1/user_saved_products?email_alerts_enabled=eq.true&select=id,user_id,email,product_id,product_name,last_known_price,target_price`;
  const res = await fetch(queryUrl, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch user_saved_products (${res.status}): ${errText}`);
  }

  const watchedRows = await res.json();
  if (!Array.isArray(watchedRows) || watchedRows.length === 0) {
    console.log('No active saved product watches found.');
    return;
  }

  const userDrops = new Map();
  const baselineUpdates = [];

  for (const row of watchedRows) {
    const product = productMap.get(row.product_id);
    const best = getLowestOffer(product);
    if (!best) continue;

    const prevPrice = Number(row.last_known_price);
    const targetPrice = Number(row.target_price);

    if (!Number.isFinite(prevPrice) || prevPrice <= 0) {
      baselineUpdates.push({
        id: row.id,
        last_known_price: best.price,
        ...(!row.product_name && product.name ? { product_name: product.name } : {}),
      });
      continue;
    }

    const droppedBelowPrev = best.price < prevPrice - 0.01;
    const hitTarget = Number.isFinite(targetPrice) && targetPrice > 0 && best.price <= targetPrice && prevPrice > targetPrice;

    if (droppedBelowPrev || hitTarget) {
      const email = String(row.email || '').trim().toLowerCase();
      if (!email) continue;
      if (!userDrops.has(email)) userDrops.set(email, []);
      userDrops.get(email).push({
        rowId: row.id,
        name: product.name || row.product_name || row.product_id,
        oldPrice: prevPrice,
        newPrice: best.price,
        storeName: best.storeName,
        promoBadge: best.promoBadge,
      });
    } else if (best.price > prevPrice) {
      baselineUpdates.push({ id: row.id, last_known_price: best.price });
    }
  }

  let sentCount = 0;
  for (const [email, drops] of userDrops.entries()) {
    const totalSaved = drops.reduce((sum, d) => sum + Math.max(0, d.oldPrice - d.newPrice), 0);
    const subject =
      drops.length === 1
        ? `Price drop: ${drops[0].name} is now R${drops[0].newPrice.toFixed(2)} at ${drops[0].storeName}`
        : `Price drops on ${drops.length} saved Chuse items (Save R${totalSaved.toFixed(2)})`;

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [email],
        subject,
        html: buildDigestHtml(drops),
        text: buildDigestText(drops),
      }),
    });

    if (mailRes.ok) {
      sentCount++;
      for (const d of drops) {
        baselineUpdates.push({
          id: d.rowId,
          last_known_price: d.newPrice,
          last_notified_at: new Date().toISOString(),
        });
      }
    } else {
      console.error(`Resend failed for ${email}: ${await mailRes.text()}`);
    }
  }

  let updatedCount = 0;
  for (const upd of baselineUpdates) {
    const patchUrl = `${SUPABASE_URL}/rest/v1/user_saved_products?id=eq.${encodeURIComponent(upd.id)}`;
    const patchRes = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        last_known_price: upd.last_known_price,
        ...(upd.product_name ? { product_name: upd.product_name } : {}),
        ...(upd.last_notified_at ? { last_notified_at: upd.last_notified_at } : {}),
        updated_at: new Date().toISOString(),
      }),
    });

    if (patchRes.ok) {
      updatedCount++;
    } else {
      console.error(`Failed to update baseline for row ${upd.id} (${patchRes.status}): ${await patchRes.text()}`);
    }
  }

  console.log(`Price-drop check complete. Sent ${sentCount} digest email(s), updated ${updatedCount}/${baselineUpdates.length} baseline(s).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error('send_price_drop_emails failed:', err);
    process.exit(1);
  });
}