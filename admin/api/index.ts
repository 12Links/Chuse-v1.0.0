import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Load admin/.env first, falling back to repo root ../.env for local dev
const localEnvPath = path.resolve(process.cwd(), '.env');
const parentEnvPath = path.resolve(process.cwd(), '..', '.env');
if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath });
}
if (fs.existsSync(parentEnvPath)) {
  dotenv.config({ path: parentEnvPath });
}

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const CUSTOMER_APP_URL = (process.env.CUSTOMER_APP_URL || 'https://chuse-chi.vercel.app').trim().replace(/\/+$/, '');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_RETAILERS = new Set([
  'checkers',
  'pnp',
  'woolworths',
  'shoprite',
  'spar',
  'foodlovers',
  'boxer',
]);

interface AdminActor {
  uid: string;
  email: string;
  role: 'super_admin' | 'admin' | 'support';
}

declare global {
  namespace Express {
    interface Request {
      adminActor?: AdminActor;
    }
  }
}

let supabaseAdmin: SupabaseClient | null = null;
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY && !SUPABASE_URL.includes('placeholder-project')) {
  supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function sanitizeText(raw: unknown, maxLen = 200): string {
  return String(raw ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizePhone(raw: unknown): string {
  const cleaned = String(raw ?? '').trim().replace(/[\s()-]/g, '');
  if (!cleaned) return '';
  // Convert South African local format 0XXXXXXXXX to E.164 +27XXXXXXXXX
  if (/^0\d{9}$/.test(cleaned)) {
    return `+27${cleaned.slice(1)}`;
  }
  if (/^\+\d{7,15}$/.test(cleaned)) {
    return cleaned;
  }
  return '';
}

function isUserBanned(user: any): boolean {
  if (!user?.banned_until) return false;
  const ts = Date.parse(user.banned_until);
  return Number.isFinite(ts) && ts > Date.now();
}

async function writeAuditLog(params: {
  actor: AdminActor;
  targetUserId?: string;
  targetEmail?: string;
  action: string;
  reason?: string;
  changes?: Record<string, unknown>;
}): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    await supabaseAdmin.from('admin_audit_logs').insert({
      admin_user_id: params.actor.uid,
      admin_email: params.actor.email,
      target_user_id: params.targetUserId || null,
      target_email: params.targetEmail || null,
      action: params.action,
      reason: sanitizeText(params.reason, 400) || null,
      changes: params.changes || {},
    });
  } catch (err: any) {
    console.error('[Admin Audit Log Error]', err?.message || err);
  }
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const adminRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many admin requests. Please slow down briefly.' },
  validate: { xForwardedForHeader: false },
});

const sensitiveActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Support action rate limit reached. Please wait a few minutes.' },
  validate: { xForwardedForHeader: false },
});

// Health check (no secrets exposed)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'chuse-admin-api',
    supabaseConfigured: Boolean(supabaseAdmin),
    timestamp: new Date().toISOString(),
  });
});

// Strict server-side admin verification middleware
async function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  if (!supabaseAdmin) {
    res.status(503).json({
      error: 'Admin backend is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Invalid access token.' });
    return;
  }

  try {
    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    const authUser = userData?.user;
    if (userErr || !authUser?.id || !authUser?.email) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const { data: adminRow, error: adminErr } = await supabaseAdmin
      .from('admin_users')
      .select('user_id, email, role, is_active')
      .eq('user_id', authUser.id)
      .eq('is_active', true)
      .maybeSingle();

    if (adminErr || !adminRow) {
      res.status(403).json({
        error: 'Access denied. Your account is not authorized in public.admin_users.',
      });
      return;
    }

    req.adminActor = {
      uid: authUser.id,
      email: authUser.email,
      role: (adminRow.role as AdminActor['role']) || 'support',
    };
    next();
  } catch (err: any) {
    console.error('[requireAdmin Error]', err?.message || err);
    res.status(500).json({ error: 'Could not verify admin session.' });
  }
}

app.use('/api/admin', adminRateLimiter, requireAdmin);

// GET /api/admin/me
app.get('/api/admin/me', (req, res) => {
  res.json({
    admin: req.adminActor,
    customerAppUrl: CUSTOMER_APP_URL,
  });
});

// GET /api/admin/users?q=&page=1&perPage=50
app.get('/api/admin/users', async (req, res) => {
  try {
    const query = sanitizeText(req.query.q, 120).toLowerCase();
    const page = Math.max(1, Math.min(50, Number(req.query.page) || 1));
    const perPage = Math.max(1, Math.min(200, Number(req.query.perPage) || 100));

    const { data: authList, error: listErr } = await supabaseAdmin!.auth.admin.listUsers({
      page,
      perPage,
    });
    if (listErr) {
      res.status(500).json({ error: listErr.message || 'Failed to list users.' });
      return;
    }

    const authUsers = authList?.users || [];
    const userIds = authUsers.map((u) => u.id);

    const [profilesRes, savedRes, adminsRes] = await Promise.all([
      userIds.length > 0
        ? supabaseAdmin!
            .from('profiles')
            .select('id, email, display_name, preferred_store_location, loyalty_cards, loyalty_card_details, updated_at')
            .in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      userIds.length > 0
        ? supabaseAdmin!
            .from('user_saved_products')
            .select('user_id')
            .in('user_id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      supabaseAdmin!.from('admin_users').select('user_id, role, is_active'),
    ]);

    const profileMap = new Map<string, any>();
    for (const p of (profilesRes.data || []) as any[]) {
      profileMap.set(p.id, p);
    }

    const savedCountMap = new Map<string, number>();
    for (const s of (savedRes.data || []) as any[]) {
      savedCountMap.set(s.user_id, (savedCountMap.get(s.user_id) || 0) + 1);
    }

    const adminRoleMap = new Map<string, string>();
    for (const a of (adminsRes.data || []) as any[]) {
      if (a.is_active) adminRoleMap.set(a.user_id, a.role);
    }

    let customers = authUsers.map((u) => {
      const prof = profileMap.get(u.id);
      const displayName =
        prof?.display_name ||
        u.user_metadata?.displayName ||
        u.user_metadata?.full_name ||
        (u.email ? u.email.split('@')[0] : 'Customer');
      const loyaltyCards = prof?.loyalty_cards || u.user_metadata?.loyaltyCards || {};
      const linkedCardsCount = Object.values(loyaltyCards).filter(Boolean).length;

      return {
        id: u.id,
        email: u.email || prof?.email || '',
        phone: u.phone || '',
        displayName,
        province: prof?.preferred_store_location || u.user_metadata?.province || 'Gauteng',
        emailConfirmed: Boolean(u.email_confirmed_at),
        emailConfirmedAt: u.email_confirmed_at || null,
        isBanned: isUserBanned(u),
        bannedUntil: u.banned_until || null,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
        providers: (u.app_metadata?.providers as string[]) || (u.app_metadata?.provider ? [u.app_metadata.provider] : ['email']),
        linkedCardsCount,
        savedProductsCount: savedCountMap.get(u.id) || 0,
        adminRole: adminRoleMap.get(u.id) || null,
      };
    });

    if (query) {
      customers = customers.filter(
        (c) =>
          c.email.toLowerCase().includes(query) ||
          c.displayName.toLowerCase().includes(query) ||
          c.id.toLowerCase().includes(query) ||
          c.phone.toLowerCase().includes(query) ||
          c.province.toLowerCase().includes(query)
      );
    }

    res.json({
      users: customers,
      total: customers.length,
      stats: {
        totalUsers: authUsers.length,
        unverifiedCount: authUsers.filter((u) => !u.email_confirmed_at).length,
        suspendedCount: authUsers.filter((u) => isUserBanned(u)).length,
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/users]', err?.message || err);
    res.status(500).json({ error: 'Failed to load customers.' });
  }
});

// GET /api/admin/users/:id
app.get('/api/admin/users/:id', async (req, res) => {
  const userId = String(req.params.id || '').trim();
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'Invalid user ID format.' });
    return;
  }

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const [profileRes, savedRes, logsRes] = await Promise.all([
      supabaseAdmin!.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabaseAdmin!
        .from('user_saved_products')
        .select('id, product_id, product_name, last_known_price, email_alerts_enabled, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(25),
      supabaseAdmin!
        .from('admin_audit_logs')
        .select('id, admin_email, action, reason, changes, created_at')
        .eq('target_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(25),
    ]);

    const prof = profileRes.data;
    res.json({
      user: {
        id: u.id,
        email: u.email || prof?.email || '',
        phone: u.phone || '',
        displayName:
          prof?.display_name ||
          u.user_metadata?.displayName ||
          u.user_metadata?.full_name ||
          '',
        province: prof?.preferred_store_location || u.user_metadata?.province || 'Gauteng',
        avatarUrl: prof?.avatar_url || u.user_metadata?.avatar_url || null,
        emailConfirmed: Boolean(u.email_confirmed_at),
        emailConfirmedAt: u.email_confirmed_at || null,
        isBanned: isUserBanned(u),
        bannedUntil: u.banned_until || null,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
        providers: (u.app_metadata?.providers as string[]) || ['email'],
        loyaltyCards: prof?.loyalty_cards || u.user_metadata?.loyaltyCards || {},
        loyaltyCardDetails: prof?.loyalty_card_details || u.user_metadata?.loyaltyCardDetails || {},
        savedProducts: savedRes.data || [],
        auditLogs: logsRes.data || [],
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/users/:id]', err?.message || err);
    res.status(500).json({ error: 'Failed to load customer details.' });
  }
});

// POST /api/admin/users/:id/password-reset
app.post('/api/admin/users/:id/password-reset', sensitiveActionLimiter, async (req, res) => {
  const userId = String(req.params.id || '').trim();
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'Invalid user ID format.' });
    return;
  }

  const mode = req.body?.mode === 'link' ? 'link' : 'email';
  const reason = sanitizeText(req.body?.reason, 300);

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u?.email) {
      res.status(404).json({ error: 'Customer or customer email not found.' });
      return;
    }

    const redirectTo = `${CUSTOMER_APP_URL}/auth?mode=reset`;

    if (mode === 'link') {
      const { data: linkData, error: linkErr } = await supabaseAdmin!.auth.admin.generateLink({
        type: 'recovery',
        email: u.email,
        options: { redirectTo },
      });
      if (linkErr || !linkData?.properties?.action_link) {
        res.status(500).json({ error: linkErr?.message || 'Failed to generate recovery link.' });
        return;
      }

      await writeAuditLog({
        actor: req.adminActor!,
        targetUserId: u.id,
        targetEmail: u.email,
        action: 'generate_recovery_link',
        reason,
        changes: { redirectTo },
      });

      res.json({
        success: true,
        mode: 'link',
        actionLink: linkData.properties.action_link,
        message: `One-time password reset link generated for ${u.email}.`,
      });
      return;
    }

    // Send standard Supabase recovery email
    const { error: resetErr } = await supabaseAdmin!.auth.resetPasswordForEmail(u.email, {
      redirectTo,
    });
    if (resetErr) {
      res.status(500).json({ error: resetErr.message || 'Failed to send password reset email.' });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: u.id,
      targetEmail: u.email,
      action: 'send_password_reset_email',
      reason,
      changes: { redirectTo },
    });

    res.json({
      success: true,
      mode: 'email',
      message: `Password reset email sent to ${u.email}.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/users/:id/password-reset]', err?.message || err);
    res.status(500).json({ error: 'Password reset action failed.' });
  }
});

// POST /api/admin/users/:id/login-help
app.post('/api/admin/users/:id/login-help', sensitiveActionLimiter, async (req, res) => {
  const userId = String(req.params.id || '').trim();
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'Invalid user ID format.' });
    return;
  }

  const action = String(req.body?.action || '').trim();
  const reason = sanitizeText(req.body?.reason, 300);

  if (!['confirm_email', 'magic_link', 'revoke_sessions'].includes(action)) {
    res.status(400).json({ error: 'Unsupported login-help action.' });
    return;
  }

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    if (action === 'confirm_email') {
      const { error: updErr } = await supabaseAdmin!.auth.admin.updateUserById(userId, {
        email_confirm: true,
      });
      if (updErr) {
        res.status(500).json({ error: updErr.message || 'Could not confirm email.' });
        return;
      }

      await writeAuditLog({
        actor: req.adminActor!,
        targetUserId: u.id,
        targetEmail: u.email,
        action: 'confirm_email',
        reason,
        changes: { email_confirm: true },
      });

      res.json({
        success: true,
        message: `Email manually confirmed for ${u.email}. They can sign in now.`,
      });
      return;
    }

    if (action === 'magic_link') {
      if (!u.email) {
        res.status(400).json({ error: 'Customer has no email address.' });
        return;
      }

      const redirectTo = CUSTOMER_APP_URL;
      const { data: linkData, error: linkErr } = await supabaseAdmin!.auth.admin.generateLink({
        type: 'magiclink',
        email: u.email,
        options: { redirectTo },
      });
      if (linkErr || !linkData?.properties?.action_link) {
        res.status(500).json({ error: linkErr?.message || 'Could not generate magic sign-in link.' });
        return;
      }

      await writeAuditLog({
        actor: req.adminActor!,
        targetUserId: u.id,
        targetEmail: u.email,
        action: 'generate_magic_link',
        reason,
        changes: { redirectTo },
      });

      res.json({
        success: true,
        actionLink: linkData.properties.action_link,
        message: `One-time magic sign-in link generated for ${u.email}.`,
      });
      return;
    }

    // revoke_sessions: call Supabase Auth Admin logout endpoint for the user
    const logoutRes = await fetch(
      `${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(userId)}/logout?scope=global`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
      }
    );

    if (!logoutRes.ok && logoutRes.status !== 204) {
      const errBody = await logoutRes.text();
      res.status(500).json({ error: `Failed to sign out customer sessions (${logoutRes.status}): ${errBody.slice(0, 140)}` });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: u.id,
      targetEmail: u.email,
      action: 'revoke_sessions',
      reason,
      changes: { scope: 'global' },
    });

    res.json({
      success: true,
      message: `Signed out all active sessions for ${u.email}.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/users/:id/login-help]', err?.message || err);
    res.status(500).json({ error: 'Login assistance action failed.' });
  }
});

// PATCH /api/admin/users/:id/details — update locked personal details
app.patch('/api/admin/users/:id/details', sensitiveActionLimiter, async (req, res) => {
  const userId = String(req.params.id || '').trim();
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'Invalid user ID format.' });
    return;
  }

  const reason = sanitizeText(req.body?.reason, 300);

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const { data: existingProfile } = await supabaseAdmin!
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    const authUpdate: Record<string, any> = {};
    const profileUpdate: Record<string, any> = {};
    const metadataPatch: Record<string, any> = { ...(u.user_metadata || {}) };
    const changes: Record<string, { before: unknown; after: unknown }> = {};

    // 1. Primary Email (locked on client side)
    if (typeof req.body?.email === 'string') {
      const nextEmail = req.body.email.trim().toLowerCase();
      if (!EMAIL_RE.test(nextEmail) || nextEmail.length > 254) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (nextEmail !== (u.email || '').toLowerCase()) {
        authUpdate.email = nextEmail;
        authUpdate.email_confirm = true;
        profileUpdate.email = nextEmail;
        changes.email = { before: u.email || '', after: nextEmail };
      }
    }

    // 2. Phone number (locked on client side)
    if (typeof req.body?.phone === 'string') {
      const rawPhone = req.body.phone.trim();
      if (rawPhone) {
        const normalized = normalizePhone(rawPhone);
        if (!normalized) {
          res.status(400).json({
            error: 'Invalid phone number. Use SA format (0821234567) or E.164 (+27821234567).',
          });
          return;
        }
        if (normalized !== (u.phone || '')) {
          authUpdate.phone = normalized;
          authUpdate.phone_confirm = true;
          changes.phone = { before: u.phone || '', after: normalized };
        }
      }
    }

    // 3. Display Name
    if (typeof req.body?.displayName === 'string') {
      const nextName = sanitizeText(req.body.displayName, 80);
      if (nextName && nextName !== (existingProfile?.display_name || '')) {
        profileUpdate.display_name = nextName;
        metadataPatch.displayName = nextName;
        authUpdate.user_metadata = metadataPatch;
        changes.displayName = { before: existingProfile?.display_name || '', after: nextName };
      }
    }

    // 4. Province / Preferred Store Location
    if (typeof req.body?.province === 'string') {
      const nextProvince = sanitizeText(req.body.province, 64);
      if (nextProvince && nextProvince !== (existingProfile?.preferred_store_location || '')) {
        profileUpdate.preferred_store_location = nextProvince;
        metadataPatch.province = nextProvince;
        authUpdate.user_metadata = metadataPatch;
        changes.province = {
          before: existingProfile?.preferred_store_location || '',
          after: nextProvince,
        };
      }
    }

    // 5. Verified Loyalty Card Overrides (blocked from self-verification on client side)
    if (req.body?.loyaltyCardOverride && typeof req.body.loyaltyCardOverride === 'object') {
      const retailerKey = String(req.body.loyaltyCardOverride.retailerKey || '').trim();
      if (!VALID_RETAILERS.has(retailerKey)) {
        res.status(400).json({ error: 'Invalid loyalty retailer key.' });
        return;
      }

      const currentCards = { ...(existingProfile?.loyalty_cards || u.user_metadata?.loyaltyCards || {}) };
      const currentDetails = { ...(existingProfile?.loyalty_card_details || u.user_metadata?.loyaltyCardDetails || {}) };

      if (req.body.loyaltyCardOverride.unlink === true) {
        currentCards[retailerKey] = false;
        delete currentDetails[retailerKey];
        changes[`loyalty.${retailerKey}`] = { before: 'linked', after: 'unlinked' };
      } else if (typeof req.body.loyaltyCardOverride.verified === 'boolean') {
        const verified = req.body.loyaltyCardOverride.verified;
        currentCards[retailerKey] = true;
        currentDetails[retailerKey] = {
          ...(currentDetails[retailerKey] || {}),
          verified,
          verificationStatus: verified ? 'verified' : 'pending_otp',
          linkedAt: currentDetails[retailerKey]?.linkedAt || new Date().toISOString(),
        };
        changes[`loyalty.${retailerKey}.verified`] = {
          before: Boolean(existingProfile?.loyalty_card_details?.[retailerKey]?.verified),
          after: verified,
        };
      }

      profileUpdate.loyalty_cards = currentCards;
      profileUpdate.loyalty_card_details = currentDetails;
      metadataPatch.loyaltyCards = currentCards;
      metadataPatch.loyaltyCardDetails = currentDetails;
      authUpdate.user_metadata = metadataPatch;
    }

    if (Object.keys(changes).length === 0) {
      res.json({ success: true, message: 'No changes detected.', changes: {} });
      return;
    }

    if (Object.keys(authUpdate).length > 0) {
      const { error: authUpdErr } = await supabaseAdmin!.auth.admin.updateUserById(userId, authUpdate);
      if (authUpdErr) {
        res.status(400).json({ error: authUpdErr.message || 'Failed to update Supabase Auth user.' });
        return;
      }
    }

    if (Object.keys(profileUpdate).length > 0) {
      profileUpdate.updated_at = new Date().toISOString();
      const { error: profErr } = await supabaseAdmin!
        .from('profiles')
        .upsert(
          {
            id: userId,
            email: profileUpdate.email || u.email || '',
            ...profileUpdate,
          },
          { onConflict: 'id' }
        );
      if (profErr) {
        console.warn('[Admin Profile Sync Warning]', profErr.message);
      }
    }

    // Keep user_saved_products alert email in sync if primary email changed
    if (changes.email?.after) {
      await supabaseAdmin!
        .from('user_saved_products')
        .update({ email: String(changes.email.after), updated_at: new Date().toISOString() })
        .eq('user_id', userId);
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: userId,
      targetEmail: String(changes.email?.after || u.email || ''),
      action: req.body?.loyaltyCardOverride ? 'update_loyalty_verification' : 'update_personal_details',
      reason,
      changes,
    });

    res.json({
      success: true,
      message: 'Customer details updated successfully.',
      changes,
    });
  } catch (err: any) {
    console.error('[PATCH /api/admin/users/:id/details]', err?.message || err);
    res.status(500).json({ error: 'Failed to update customer details.' });
  }
});

// POST /api/admin/users/:id/account-status — suspend or restore account
app.post('/api/admin/users/:id/account-status', sensitiveActionLimiter, async (req, res) => {
  const userId = String(req.params.id || '').trim();
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'Invalid user ID format.' });
    return;
  }

  const suspend = Boolean(req.body?.suspend);
  const reason = sanitizeText(req.body?.reason, 300);

  if (suspend && userId === req.adminActor!.uid) {
    res.status(400).json({ error: 'You cannot suspend your own admin account.' });
    return;
  }

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const { error: updErr } = await supabaseAdmin!.auth.admin.updateUserById(userId, {
      ban_duration: suspend ? '876000h' : 'none',
    });
    if (updErr) {
      res.status(500).json({ error: updErr.message || 'Could not update account status.' });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: userId,
      targetEmail: u.email,
      action: suspend ? 'suspend_account' : 'restore_account',
      reason,
      changes: { suspended: suspend },
    });

    res.json({
      success: true,
      message: suspend
        ? `Account suspended for ${u.email}.`
        : `Account restored for ${u.email}.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/users/:id/account-status]', err?.message || err);
    res.status(500).json({ error: 'Could not update account status.' });
  }
});

// GET /api/admin/audit-logs?limit=50
app.get('/api/admin/audit-logs', async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 60));
    const targetUserId = String(req.query.targetUserId || '').trim();

    let query = supabaseAdmin!
      .from('admin_audit_logs')
      .select('id, admin_user_id, admin_email, target_user_id, target_email, action, reason, changes, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (targetUserId && UUID_RE.test(targetUserId)) {
      query = query.eq('target_user_id', targetUserId);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ logs: data || [] });
  } catch (err: any) {
    console.error('[GET /api/admin/audit-logs]', err?.message || err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Admin API route not found.' });
});

export default app;
