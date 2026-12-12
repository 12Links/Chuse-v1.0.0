import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const FROM_EMAIL = (process.env.ALERT_FROM_EMAIL || '').trim() || 'Chuse Price Alerts <alerts@chuse.co.za>';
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

function buildDigestHtml(drops) {
  const rows = drops
    .map(
      (d) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;">
          <div style="font-weight:700;color:#111827;font-size:15px;">${escapeHtml(d.name)}</div>
          <div style="color:#4b5563;font-size:13px;margin-top:2px;">
            Lowest at <strong>${escapeHtml(d.storeName)}</strong>
            ${d.promoBadge ? `<span style="background:#fef08a;color:#854d0e;padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700;margin-left:6px;">${escapeHtml(d.promoBadge)}</span>` : ''}
          </div>
        </td>
        <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap;">
          <div style="font-weight:800;color:#16a34a;font-size:16px;">R${d.newPrice.toFixed(2)}</div>
          <div style="color:#9ca3af;text-decoration:line-through;font-size:12px;">R${d.oldPrice.toFixed(2)}</div>
        </td>
      </tr>`
    )
    .join('');

  return `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff;color:#111827;">
    <div style="margin-bottom:16px;">
      <span style="font-size:22px;font-weight:900;letter-spacing:-0.5px;">chuse<span style="color:#eab308;">.</span></span>
      <span style="font-size:12px;color:#6b7280;margin-left:8px;">Durban Grocery Price Watch</span>
    </div>
    <h2 style="font-size:18px;margin:0 0 8px;">Price drop on ${drops.length} saved item${drops.length > 1 ? 's' : ''}</h2>
    <p style="font-size:14px;color:#4b5563;margin:0 0 16px;">
      Good news — we spotted lower supermarket prices on items in your Chuse watchlist this morning:
    </p>
    <table style="width:100%;border-collapse:collapse;">${rows}</table>
    <div style="margin-top:24px;text-align:center;">
      <a href="${escapeHtml(APP_URL)}/lists" style="display:inline-block;background:#FFE600;color:#111827;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:14px;">
        Compare Basket Split in Chuse
      </a>
    </div>
    <p style="font-size:11px;color:#9ca3af;margin-top:24px;">
      You received this alert because you saved these items in Chuse. Manage alerts anytime in Account &amp; Settings.
    </p>
  </div>`;
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !RESEND_API_KEY) {
    console.log('Skipping price-drop emails: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or RESEND_API_KEY not configured.');
    return;
  }

  const catalogPath = path.join(process.cwd(), 'public', 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const productMap = new Map(catalog.map((p) => [p.id, p]));

  // Fetch active saved items from Supabase REST API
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

    // Initialize baseline price if first time tracked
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
      // Update upward baseline silently so future drops from the new price trigger alerts
      baselineUpdates.push({ id: row.id, last_known_price: best.price });
    }
  }

  // Send one consolidated digest email per user via Resend
  let sentCount = 0;
  for (const [email, drops] of userDrops.entries()) {
    const subject =
      drops.length === 1
        ? `Price drop: ${drops[0].name} is now R${drops[0].newPrice.toFixed(2)} at ${drops[0].storeName}`
        : `Price drops on ${drops.length} of your saved Chuse items`;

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

  // Persist updated baselines back to Supabase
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
