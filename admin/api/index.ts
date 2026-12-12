import crypto from 'crypto';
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

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  ''
)
  .trim()
  .replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  ''
).trim();
const CUSTOMER_APP_URL = (process.env.CUSTOMER_APP_URL || 'https://chuse-chi.vercel.app').trim().replace(/\/+$/, '');
const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const ALERT_FROM_EMAIL = (process.env.ALERT_FROM_EMAIL || '').trim() || 'Chuse Price Alerts <alerts@chuse.co.za>';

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

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

function getChallengeSecret(): string {
  return SUPABASE_SERVICE_ROLE_KEY || 'chuse-admin-ephemeral-secret';
}

function signEmailChangeChallenge(payload: {
  userId: string;
  newEmail: string;
  code: string;
  exp: number;
}): string {
  const codeHash = crypto
    .createHmac('sha256', getChallengeSecret())
    .update(`${payload.userId}:${payload.newEmail}:${payload.code}`)
    .digest('hex');
  const body = Buffer.from(
    JSON.stringify({
      userId: payload.userId,
      newEmail: payload.newEmail,
      codeHash,
      exp: payload.exp,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getChallengeSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyEmailChangeChallenge(
  token: string,
  userId: string,
  newEmail: string,
  code: string
): { valid: boolean; error?: string } {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return { valid: false, error: 'Invalid verification token.' };
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getChallengeSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, error: 'Verification session signature mismatch.' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return { valid: false, error: 'Verification code expired. Please send a new code.' };
    }
    if (parsed.userId !== userId || parsed.newEmail !== newEmail) {
      return { valid: false, error: 'Verification code does not match this email change request.' };
    }
    const candidateHash = crypto
      .createHmac('sha256', getChallengeSecret())
      .update(`${userId}:${newEmail}:${code}`)
      .digest('hex');
    const a = Buffer.from(String(parsed.codeHash || ''));
    const b = Buffer.from(candidateHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, error: 'Incorrect 6-digit verification code.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: 'Malformed verification token.' };
  }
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

function sanitizePostgrestSearch(raw: unknown, maxLen = 80): string {
  return String(raw ?? '')
    .replace(/[\x00-\x1F\x7F,().*%_\\'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function requireRole(...allowedRoles: Array<AdminActor['role']>) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const role = req.adminActor?.role;
    if (!role || !allowedRoles.includes(role)) {
      res.status(403).json({
        error: `This action requires ${allowedRoles.join(' or ')} privileges.`,
      });
      return;
    }
    next();
  };
}

async function isAdminAccount(userId: string): Promise<boolean> {
  if (!supabaseAdmin || !UUID_RE.test(userId)) return false;
  const { data } = await supabaseAdmin
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  return Boolean(data);
}

// Middleware to strictly isolate staff/admin accounts from customer-support routes
async function ensureTargetIsCustomer(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const userId = String(req.params.id || '').trim();
  if (!UUID_RE.test(userId)) {
    res.status(400).json({ error: 'Invalid customer ID format.' });
    return;
  }
  if (await isAdminAccount(userId)) {
    res.status(403).json({
      error: 'Admin staff accounts are isolated from the customer directory. Manage them under Admin Team.',
    });
    return;
  }
  next();
}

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

    const adminUserIds = new Set<string>();
    for (const a of (adminsRes.data || []) as any[]) {
      adminUserIds.add(a.user_id);
    }

    // Strictly exclude staff/admin accounts from the customer directory
    const shopperUsers = authUsers.filter((u) => !adminUserIds.has(u.id));

    let customers = shopperUsers.map((u) => {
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
        adminRole: null,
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
        totalUsers: shopperUsers.length,
        unverifiedCount: shopperUsers.filter((u) => !u.email_confirmed_at).length,
        suspendedCount: shopperUsers.filter((u) => isUserBanned(u)).length,
        adminStaffCount: adminUserIds.size,
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/users]', err?.message || err);
    res.status(500).json({ error: 'Failed to load customers.' });
  }
});

// Enforce strict customer-only isolation on all /api/admin/users/:id* endpoints
app.use('/api/admin/users/:id', ensureTargetIsCustomer);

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

    // 1. Primary Email changes MUST go through the verified 6-digit code flow
    if (
      typeof req.body?.email === 'string' &&
      req.body.email.trim().toLowerCase() !== (u.email || '').toLowerCase()
    ) {
      res.status(400).json({
        error: 'Changing customer email requires sending and verifying a 6-digit code to the new email.',
      });
      return;
    }

    // 2. Display Name (editable by admin, locked on client)
    if (typeof req.body?.displayName === 'string') {
      const nextName = sanitizeText(req.body.displayName, 80);
      const currentName =
        existingProfile?.display_name ||
        u.user_metadata?.displayName ||
        u.user_metadata?.full_name ||
        '';
      if (nextName && nextName !== currentName) {
        profileUpdate.display_name = nextName;
        metadataPatch.displayName = nextName;
        authUpdate.user_metadata = metadataPatch;
        changes.displayName = { before: currentName, after: nextName };
      }
    }

    // 2. Phone number (locked on client side, editable by admin)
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

    // 3. Province / Preferred Store Location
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

// POST /api/admin/users/:id/email-change/request — send 6-digit verification code to new email
app.post('/api/admin/users/:id/email-change/request', sensitiveActionLimiter, async (req, res) => {
  const userId = String(req.params.id || '').trim();
  const newEmail = String(req.body?.newEmail || '').trim().toLowerCase();
  const reason = sanitizeText(req.body?.reason, 300);

  if (!EMAIL_RE.test(newEmail) || newEmail.length > 254) {
    res.status(400).json({ error: 'Please enter a valid new email address.' });
    return;
  }

  if (!RESEND_API_KEY) {
    res.status(503).json({
      error: 'RESEND_API_KEY must be configured in Vercel to verify new customer email addresses.',
    });
    return;
  }

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    if (newEmail === (u.email || '').toLowerCase()) {
      res.status(400).json({ error: 'The new email address is the same as the current email.' });
      return;
    }

    // Ensure no other account already uses newEmail
    const { data: existingList } = await supabaseAdmin!.auth.admin.listUsers({ page: 1, perPage: 200 });
    const collision = (existingList?.users || []).find(
      (other) => other.id !== userId && (other.email || '').toLowerCase() === newEmail
    );
    if (collision) {
      res.status(409).json({ error: 'That email address is already registered to another account.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const verificationToken = signEmailChangeChallenge({ userId, newEmail, code, exp: expiresAt });

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: ALERT_FROM_EMAIL.replace('Price Alerts', 'Support'),
        reply_to: 'info@12links.co.za',
        to: [newEmail],
        subject: `Verify your new Chuse email address — Code ${code}`,
        html: `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#ffffff;color:#111827;">
            <div style="font-size:22px;font-weight:900;letter-spacing:-0.5px;margin-bottom:14px;">
              chuse<span style="color:#eab308;">.</span>
              <span style="font-size:12px;color:#6b7280;font-weight:500;margin-left:8px;">Email Change Verification</span>
            </div>
            <p style="font-size:14px;color:#1f2937;line-height:1.5;margin:0 0 14px;">
              Chuse Customer Support is updating the email address on your account to <strong>${escapeHtml(newEmail)}</strong>.
              Share this 6-digit verification code with your support agent to confirm this email address:
            </p>
            <div style="font-size:30px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;border-radius:12px;background:#f8f9fa;border:1px solid #e5e7eb;color:#0a0a0a;font-family:monospace;">
              ${code}
            </div>
            <p style="font-size:12px;color:#6b7280;margin-top:16px;">
              This code expires in 10 minutes. If you did not request an email change with Chuse Support, you can ignore this email.
            </p>
          </div>`,
      }),
    });

    if (!mailRes.ok) {
      const errText = await mailRes.text();
      res.status(502).json({
        error: `Could not send verification email via Resend (${mailRes.status}): ${errText.slice(0, 140)}`,
      });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: userId,
      targetEmail: u.email,
      action: 'email_change_code_sent',
      reason,
      changes: { currentEmail: u.email, pendingNewEmail: newEmail },
    });

    res.json({
      success: true,
      verificationToken,
      newEmail,
      expiresInMinutes: 10,
      message: `6-digit verification code sent to ${newEmail}. Ask the customer for the code to complete the change.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/users/:id/email-change/request]', err?.message || err);
    res.status(500).json({ error: 'Failed to send verification code to new email.' });
  }
});

// POST /api/admin/users/:id/email-change/confirm — verify 6-digit code & commit email change
app.post('/api/admin/users/:id/email-change/confirm', sensitiveActionLimiter, async (req, res) => {
  const userId = String(req.params.id || '').trim();
  const newEmail = String(req.body?.newEmail || '').trim().toLowerCase();
  const code = String(req.body?.code || '').replace(/[^0-9]/g, '');
  const verificationToken = String(req.body?.verificationToken || '').trim();
  const reason = sanitizeText(req.body?.reason, 300);

  if (!EMAIL_RE.test(newEmail) || code.length !== 6 || !verificationToken) {
    res.status(400).json({ error: 'Enter the 6-digit verification code sent to the new email.' });
    return;
  }

  const check = verifyEmailChangeChallenge(verificationToken, userId, newEmail, code);
  if (!check.valid) {
    res.status(400).json({ error: check.error || 'Verification failed.' });
    return;
  }

  try {
    const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
    const u = authRes?.user;
    if (authErr || !u) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const oldEmail = u.email || '';
    const { error: updErr } = await supabaseAdmin!.auth.admin.updateUserById(userId, {
      email: newEmail,
      email_confirm: true,
    });
    if (updErr) {
      res.status(400).json({ error: updErr.message || 'Could not update Supabase Auth email.' });
      return;
    }

    const nowIso = new Date().toISOString();
    await Promise.all([
      supabaseAdmin!
        .from('profiles')
        .upsert({ id: userId, email: newEmail, updated_at: nowIso }, { onConflict: 'id' }),
      supabaseAdmin!
        .from('user_saved_products')
        .update({ email: newEmail, updated_at: nowIso })
        .eq('user_id', userId),
      supabaseAdmin!
        .from('support_tickets')
        .update({ customer_email: newEmail, updated_at: nowIso })
        .eq('user_id', userId)
        .in('status', ['open', 'in_progress']),
    ]);

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: userId,
      targetEmail: newEmail,
      action: 'email_change_verified',
      reason,
      changes: { email: { before: oldEmail, after: newEmail } },
    });

    res.json({
      success: true,
      newEmail,
      message: `Verified and updated customer email from ${oldEmail} to ${newEmail}.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/users/:id/email-change/confirm]', err?.message || err);
    res.status(500).json({ error: 'Failed to finalize verified email change.' });
  }
});

// POST /api/admin/users/:id/account-status — suspend or restore account
app.post(
  '/api/admin/users/:id/account-status',
  requireRole('super_admin', 'admin'),
  sensitiveActionLimiter,
  async (req, res) => {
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

// ============================================================================
// 1. POPIA PRIVACY TOOLS — EXPORT DATA & PERMANENT ACCOUNT DELETION
// ============================================================================

app.get('/api/admin/users/:id/export', sensitiveActionLimiter, async (req, res) => {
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

    const [profileRes, basketRes, listsRes, savedRes, discRes, logsRes] = await Promise.all([
      supabaseAdmin!.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabaseAdmin!.from('baskets').select('*').eq('user_id', userId).maybeSingle(),
      supabaseAdmin!.from('shopping_lists').select('*').eq('user_id', userId),
      supabaseAdmin!.from('user_saved_products').select('*').eq('user_id', userId),
      supabaseAdmin!.from('price_discrepancies').select('*').eq('user_id', userId),
      supabaseAdmin!
        .from('admin_audit_logs')
        .select('id, admin_email, action, reason, changes, created_at')
        .eq('target_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    const exportBundle = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.adminActor!.email,
      compliance: 'POPIA Data Subject Access Export',
      auth: {
        id: u.id,
        email: u.email,
        phone: u.phone,
        email_confirmed_at: u.email_confirmed_at,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        providers: u.app_metadata?.providers || [],
        user_metadata: u.user_metadata || {},
      },
      profile: profileRes.data || null,
      basket: basketRes.data || null,
      shoppingLists: listsRes.data || [],
      savedProductsWatchlist: savedRes.data || [],
      priceDiscrepancies: discRes.data || [],
      supportAuditHistory: logsRes.data || [],
    };

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: userId,
      targetEmail: u.email,
      action: 'popia_export_data',
      reason: sanitizeText(req.query.reason, 300) || 'Customer POPIA data export request',
      changes: {
        listsCount: (listsRes.data || []).length,
        watchlistCount: (savedRes.data || []).length,
      },
    });

    res.json({ exportData: exportBundle });
  } catch (err: any) {
    console.error('[GET /api/admin/users/:id/export]', err?.message || err);
    res.status(500).json({ error: 'Failed to export customer data.' });
  }
});

app.delete(
  '/api/admin/users/:id',
  requireRole('super_admin', 'admin'),
  sensitiveActionLimiter,
  async (req, res) => {
    const userId = String(req.params.id || '').trim();
    if (!UUID_RE.test(userId)) {
      res.status(400).json({ error: 'Invalid user ID format.' });
      return;
    }

    const reason = sanitizeText(req.body?.reason, 300);
    if (!reason || reason.length < 4) {
      res.status(400).json({
        error: 'A support reason / POPIA deletion reference is required to permanently delete an account.',
      });
      return;
    }

    if (userId === req.adminActor!.uid) {
      res.status(400).json({ error: 'You cannot delete your own admin account.' });
      return;
    }

    try {
      const { data: targetAdmin } = await supabaseAdmin!
        .from('admin_users')
        .select('user_id, is_active')
        .eq('user_id', userId)
        .eq('is_active', true)
        .maybeSingle();

      if (targetAdmin) {
        res.status(400).json({
          error: 'Deactivate or remove this user from Admin Team before deleting their account.',
        });
        return;
      }

      const { data: authRes, error: authErr } = await supabaseAdmin!.auth.admin.getUserById(userId);
      const u = authRes?.user;
      if (authErr || !u) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }

      // Clean up any user avatars stored in the avatars bucket
      try {
        const { data: files } = await supabaseAdmin!.storage.from('avatars').list(userId);
        if (Array.isArray(files) && files.length > 0) {
          const paths = files.map((f) => `${userId}/${f.name}`);
          await supabaseAdmin!.storage.from('avatars').remove(paths);
        }
      } catch {
        // Non-blocking storage cleanup
      }

      const { error: delErr } = await supabaseAdmin!.auth.admin.deleteUser(userId);
      if (delErr) {
        res.status(500).json({ error: delErr.message || 'Failed to delete customer account.' });
        return;
      }

      await writeAuditLog({
        actor: req.adminActor!,
        targetUserId: userId,
        targetEmail: u.email,
        action: 'popia_delete_account',
        reason,
        changes: { deleted: true, email: u.email },
      });

      res.json({
        success: true,
        message: `Account and associated records permanently deleted for ${u.email}.`,
      });
    } catch (err: any) {
      console.error('[DELETE /api/admin/users/:id]', err?.message || err);
      res.status(500).json({ error: 'Failed to permanently delete customer account.' });
    }
  }
);

// ============================================================================
// 2. PRICE DISCREPANCY MODERATION QUEUE
// ============================================================================

app.get('/api/admin/discrepancies', async (req, res) => {
  try {
    const statusFilter = sanitizeText(req.query.status, 24).toLowerCase() || 'all';
    let query = supabaseAdmin!
      .from('price_discrepancies')
      .select('id, user_id, product_id, product_name, store_id, reported_price, shelf_photo_url, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (['pending', 'approved', 'rejected'].includes(statusFilter)) {
      query = query.eq('status', statusFilter);
    }

    const { data: reports, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const rows = reports || [];
    const productIds = Array.from(new Set(rows.map((r) => r.product_id).filter(Boolean))) as string[];
    const priceLookup = new Map<string, { price: number; on_special: boolean; special_detail: string }>();

    if (productIds.length > 0) {
      const { data: livePrices } = await supabaseAdmin!
        .from('prices')
        .select('product_id, store_id, price, on_special, special_detail')
        .in('product_id', productIds);

      for (const lp of (livePrices || []) as any[]) {
        priceLookup.set(`${lp.product_id}:${lp.store_id}`, {
          price: Number(lp.price),
          on_special: Boolean(lp.on_special),
          special_detail: lp.special_detail || '',
        });
      }
    }

    const enriched = rows.map((r) => {
      const live = r.product_id ? priceLookup.get(`${r.product_id}:${r.store_id}`) : undefined;
      return {
        ...r,
        reported_price: Number(r.reported_price),
        current_catalog_price: live ? live.price : null,
        current_on_special: live ? live.on_special : false,
      };
    });

    res.json({
      discrepancies: enriched,
      counts: {
        total: enriched.length,
        pending: enriched.filter((r) => r.status === 'pending').length,
        approved: enriched.filter((r) => r.status === 'approved').length,
        rejected: enriched.filter((r) => r.status === 'rejected').length,
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/discrepancies]', err?.message || err);
    res.status(500).json({ error: 'Failed to load price discrepancy reports.' });
  }
});

app.post('/api/admin/discrepancies/:id/review', sensitiveActionLimiter, async (req, res) => {
  const reportId = String(req.params.id || '').trim();
  if (!UUID_RE.test(reportId)) {
    res.status(400).json({ error: 'Invalid discrepancy report ID.' });
    return;
  }

  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : '';
  if (!decision) {
    res.status(400).json({ error: 'Decision must be "approved" or "rejected".' });
    return;
  }

  const applyPrice = Boolean(req.body?.applyPrice);
  const specialDetail = sanitizeText(req.body?.specialDetail, 160);
  const reason = sanitizeText(req.body?.reason, 300);

  try {
    const { data: report, error: fetchErr } = await supabaseAdmin!
      .from('price_discrepancies')
      .select('*')
      .eq('id', reportId)
      .maybeSingle();

    if (fetchErr || !report) {
      res.status(404).json({ error: 'Discrepancy report not found.' });
      return;
    }

    const { error: updErr } = await supabaseAdmin!
      .from('price_discrepancies')
      .update({ status: decision })
      .eq('id', reportId);

    if (updErr) {
      res.status(500).json({ error: updErr.message });
      return;
    }

    let priceUpdated = false;
    if (
      decision === 'approved' &&
      applyPrice &&
      report.product_id &&
      VALID_RETAILERS.has(report.store_id) &&
      Number(report.reported_price) > 0
    ) {
      const nextPrice = Number(Number(report.reported_price).toFixed(2));
      const { error: priceErr } = await supabaseAdmin!.from('prices').upsert(
        {
          product_id: report.product_id,
          store_id: report.store_id,
          price: nextPrice,
          on_special: Boolean(specialDetail),
          special_detail: specialDetail,
          in_stock: true,
          last_updated: new Date().toISOString(),
        },
        { onConflict: 'product_id,store_id' }
      );
      if (!priceErr) {
        priceUpdated = true;
        await supabaseAdmin!.from('price_history').insert({
          product_id: report.product_id,
          store_id: report.store_id,
          price: nextPrice,
          on_special: Boolean(specialDetail),
        });
      }
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: report.user_id || undefined,
      action: `discrepancy_${decision}`,
      reason,
      changes: {
        reportId,
        productId: report.product_id,
        productName: report.product_name,
        storeId: report.store_id,
        reportedPrice: Number(report.reported_price),
        priceAppliedToCatalog: priceUpdated,
      },
    });

    res.json({
      success: true,
      priceUpdated,
      message: priceUpdated
        ? `Report approved and live ${report.store_id} price updated to R${Number(report.reported_price).toFixed(2)}.`
        : `Report marked as ${decision}.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/discrepancies/:id/review]', err?.message || err);
    res.status(500).json({ error: 'Failed to review discrepancy report.' });
  }
});

// ============================================================================
// 3. CATALOG & WEEKLY SPECIALS EDITOR
// ============================================================================

app.get('/api/admin/catalog', async (req, res) => {
  try {
    const q = sanitizePostgrestSearch(req.query.q, 80);
    const category = sanitizeText(req.query.category, 64);
    const specialsOnly = req.query.specialsOnly === 'true';
    const page = Math.max(1, Math.min(200, Number(req.query.page) || 1));
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    let specialProductIds: string[] | null = null;
    if (specialsOnly) {
      const { data: spRows } = await supabaseAdmin!
        .from('prices')
        .select('product_id')
        .eq('on_special', true)
        .limit(500);
      specialProductIds = Array.from(new Set((spRows || []).map((r: any) => r.product_id)));
      if (specialProductIds.length === 0) {
        res.json({ products: [], total: 0, page, limit });
        return;
      }
    }

    let query = supabaseAdmin!
      .from('products')
      .select('id, name, category, unit, barcode, image_url, is_popular, is_age_restricted', {
        count: 'exact',
      })
      .order('is_popular', { ascending: false })
      .order('name', { ascending: true })
      .range(offset, offset + limit - 1);

    if (q) {
      query = query.or(`name.ilike.%${q}%,barcode.ilike.%${q}%,category.ilike.%${q}%`);
    }
    if (category && category !== 'All') {
      query = query.eq('category', category);
    }
    if (specialProductIds) {
      query = query.in('id', specialProductIds.slice(0, 200));
    }

    const { data: products, count, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const prodList = products || [];
    const ids = prodList.map((p) => p.id);
    const pricesByProduct = new Map<string, any[]>();

    if (ids.length > 0) {
      const { data: priceRows } = await supabaseAdmin!
        .from('prices')
        .select('id, product_id, store_id, price, on_special, special_detail, in_stock, last_updated')
        .in('product_id', ids);

      for (const pr of (priceRows || []) as any[]) {
        if (!pricesByProduct.has(pr.product_id)) pricesByProduct.set(pr.product_id, []);
        pricesByProduct.get(pr.product_id)!.push({
          ...pr,
          price: Number(pr.price),
          in_stock: pr.in_stock !== false,
        });
      }
    }

    res.json({
      products: prodList.map((p) => ({
        ...p,
        prices: (pricesByProduct.get(p.id) || []).sort((a, b) => a.price - b.price),
      })),
      total: count ?? prodList.length,
      page,
      limit,
    });
  } catch (err: any) {
    console.error('[GET /api/admin/catalog]', err?.message || err);
    res.status(500).json({ error: 'Failed to query product catalog.' });
  }
});

app.patch(
  '/api/admin/catalog/:productId/prices/:storeId',
  requireRole('super_admin', 'admin'),
  sensitiveActionLimiter,
  async (req, res) => {
    const productId = sanitizeText(req.params.productId, 160);
    const storeId = sanitizeText(req.params.storeId, 32).toLowerCase();

    if (!productId || !VALID_RETAILERS.has(storeId)) {
      res.status(400).json({ error: 'Invalid product ID or retailer store ID.' });
      return;
    }

    const price = Number(req.body?.price);
    if (!Number.isFinite(price) || price <= 0 || price > 50000) {
      res.status(400).json({ error: 'Price must be a valid ZAR amount between R0.01 and R50,000.' });
      return;
    }

    const onSpecial = Boolean(req.body?.onSpecial);
    const specialDetail = sanitizeText(req.body?.specialDetail, 160);
    const inStock = req.body?.inStock !== false;
    const reason = sanitizeText(req.body?.reason, 300);

    try {
      const { data: existing } = await supabaseAdmin!
        .from('prices')
        .select('price, on_special, special_detail, in_stock')
        .eq('product_id', productId)
        .eq('store_id', storeId)
        .maybeSingle();

      const roundedPrice = Number(price.toFixed(2));
      const { error: upsertErr } = await supabaseAdmin!.from('prices').upsert(
        {
          product_id: productId,
          store_id: storeId,
          price: roundedPrice,
          on_special: onSpecial,
          special_detail: specialDetail,
          in_stock: inStock,
          last_updated: new Date().toISOString(),
        },
        { onConflict: 'product_id,store_id' }
      );

      if (upsertErr) {
        res.status(500).json({ error: upsertErr.message });
        return;
      }

      await supabaseAdmin!.from('price_history').insert({
        product_id: productId,
        store_id: storeId,
        price: roundedPrice,
        on_special: onSpecial,
      });

      await writeAuditLog({
        actor: req.adminActor!,
        action: 'update_catalog_price',
        reason,
        changes: {
          productId,
          storeId,
          before: existing || null,
          after: { price: roundedPrice, on_special: onSpecial, special_detail: specialDetail, in_stock: inStock },
        },
      });

      res.json({
        success: true,
        message: `Updated ${storeId} price to R${roundedPrice.toFixed(2)}.`,
      });
    } catch (err: any) {
      console.error('[PATCH /api/admin/catalog/:productId/prices/:storeId]', err?.message || err);
      res.status(500).json({ error: 'Failed to update store price.' });
    }
  }
);

// ============================================================================
// 4. PRICE-DROP ALERTS & WATCHLIST MONITOR
// ============================================================================

app.get('/api/admin/watchlists', async (_req, res) => {
  try {
    const { data: rows, error } = await supabaseAdmin!
      .from('user_saved_products')
      .select('id, user_id, email, product_id, product_name, last_known_price, target_price, email_alerts_enabled, last_notified_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(250);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const items = rows || [];
    const topMap = new Map<string, { productId: string; productName: string; watchers: number }>();
    for (const r of items) {
      const existing = topMap.get(r.product_id);
      if (existing) {
        existing.watchers++;
        if (!existing.productName && r.product_name) existing.productName = r.product_name;
      } else {
        topMap.set(r.product_id, {
          productId: r.product_id,
          productName: r.product_name || r.product_id,
          watchers: 1,
        });
      }
    }

    const topTracked = Array.from(topMap.values())
      .sort((a, b) => b.watchers - a.watchers)
      .slice(0, 10);

    res.json({
      watchlists: items,
      topTracked,
      resendConfigured: Boolean(RESEND_API_KEY),
      stats: {
        totalWatches: items.length,
        alertsEnabled: items.filter((i) => i.email_alerts_enabled).length,
        notifiedCount: items.filter((i) => Boolean(i.last_notified_at)).length,
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/watchlists]', err?.message || err);
    res.status(500).json({ error: 'Failed to load price-drop watchlists.' });
  }
});

app.patch('/api/admin/watchlists/:id', sensitiveActionLimiter, async (req, res) => {
  const rowId = String(req.params.id || '').trim();
  if (!UUID_RE.test(rowId)) {
    res.status(400).json({ error: 'Invalid watchlist row ID.' });
    return;
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof req.body?.emailAlertsEnabled === 'boolean') {
    patch.email_alerts_enabled = req.body.emailAlertsEnabled;
  }
  if (req.body?.targetPrice !== undefined) {
    const tp = req.body.targetPrice === null || req.body.targetPrice === '' ? null : Number(req.body.targetPrice);
    if (tp !== null && (!Number.isFinite(tp) || tp <= 0)) {
      res.status(400).json({ error: 'Target price must be a positive number or empty.' });
      return;
    }
    patch.target_price = tp;
  }

  try {
    const { data: updated, error } = await supabaseAdmin!
      .from('user_saved_products')
      .update(patch)
      .eq('id', rowId)
      .select('id, user_id, email, product_id, email_alerts_enabled, target_price')
      .maybeSingle();

    if (error || !updated) {
      res.status(404).json({ error: error?.message || 'Watchlist item not found.' });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: updated.user_id,
      targetEmail: updated.email,
      action: 'update_watchlist_alert',
      reason: sanitizeText(req.body?.reason, 300),
      changes: { rowId, ...patch },
    });

    res.json({ success: true, item: updated });
  } catch (err: any) {
    console.error('[PATCH /api/admin/watchlists/:id]', err?.message || err);
    res.status(500).json({ error: 'Failed to update watchlist alert.' });
  }
});

app.post('/api/admin/watchlists/test-email', sensitiveActionLimiter, async (req, res) => {
  const toEmail = String(req.body?.email || req.adminActor?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(toEmail)) {
    res.status(400).json({ error: 'Enter a valid destination email address.' });
    return;
  }

  if (!RESEND_API_KEY) {
    res.status(400).json({
      error: 'RESEND_API_KEY is not configured in the admin Vercel project environment variables yet.',
    });
    return;
  }

  try {
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: ALERT_FROM_EMAIL,
        to: [toEmail],
        subject: 'Chuse Admin Test — Price-Drop Alert Delivery Check',
        html: `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#ffffff;color:#111827;">
            <div style="font-size:22px;font-weight:900;letter-spacing:-0.5px;margin-bottom:12px;">chuse<span style="color:#eab308;">.</span></div>
            <h2 style="font-size:16px;margin:0 0 8px;">Price-Drop Alert Test Successful</h2>
            <p style="font-size:13px;color:#4b5563;line-height:1.5;">
              This is a test alert triggered from the Chuse Admin Support Portal by <strong>${escapeHtml(req.adminActor!.email)}</strong>.
              Resend email delivery is working properly.
            </p>
          </div>`,
      }),
    });

    if (!mailRes.ok) {
      const errText = await mailRes.text();
      res.status(502).json({ error: `Resend rejected request (${mailRes.status}): ${errText.slice(0, 180)}` });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetEmail: toEmail,
      action: 'send_test_alert_email',
      reason: 'Resend delivery verification test',
      changes: { toEmail },
    });

    res.json({ success: true, message: `Test price-drop email sent to ${toEmail}.` });
  } catch (err: any) {
    console.error('[POST /api/admin/watchlists/test-email]', err?.message || err);
    res.status(500).json({ error: 'Failed to send test alert email.' });
  }
});

// ============================================================================
// 5. ADMIN TEAM & ROLE MANAGEMENT (SUPER_ADMIN ONLY FOR MUTATIONS)
// ============================================================================

app.get('/api/admin/team', async (_req, res) => {
  try {
    const [{ data, error }, { data: authList }] = await Promise.all([
      supabaseAdmin!
        .from('admin_users')
        .select('user_id, email, role, is_active, created_at, updated_at')
        .order('created_at', { ascending: true }),
      supabaseAdmin!.auth.admin.listUsers({ page: 1, perPage: 200 }),
    ]);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const authMap = new Map<string, any>();
    for (const u of authList?.users || []) {
      authMap.set(u.id, u);
    }

    const enriched = (data || []).map((m) => {
      const authUser = authMap.get(m.user_id);
      return {
        ...m,
        lastSignInAt: authUser?.last_sign_in_at || null,
        emailConfirmed: Boolean(authUser?.email_confirmed_at),
      };
    });

    res.json({ team: enriched });
  } catch (err: any) {
    console.error('[GET /api/admin/team]', err?.message || err);
    res.status(500).json({ error: 'Failed to load admin team.' });
  }
});

app.post('/api/admin/team', requireRole('super_admin'), sensitiveActionLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const role = String(req.body?.role || 'support').trim();
  const reason = sanitizeText(req.body?.reason, 300);

  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (!['super_admin', 'admin', 'support'].includes(role)) {
    res.status(400).json({ error: 'Role must be super_admin, admin, or support.' });
    return;
  }

  try {
    // Locate existing auth user or create a passwordless OTP-ready user
    const { data: listed } = await supabaseAdmin!.auth.admin.listUsers({ page: 1, perPage: 200 });
    let authUser = (listed?.users || []).find((u) => (u.email || '').toLowerCase() === email);

    if (!authUser) {
      const { data: created, error: createErr } = await supabaseAdmin!.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { displayName: email.split('@')[0] },
      });
      if (createErr || !created?.user) {
        res.status(400).json({ error: createErr?.message || 'Could not provision auth account for teammate.' });
        return;
      }
      authUser = created.user;
    }

    const { data: member, error: upsertErr } = await supabaseAdmin!
      .from('admin_users')
      .upsert(
        {
          user_id: authUser.id,
          email,
          role,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('user_id, email, role, is_active, created_at, updated_at')
      .single();

    if (upsertErr) {
      res.status(500).json({ error: upsertErr.message });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: authUser.id,
      targetEmail: email,
      action: 'admin_team_add',
      reason,
      changes: { role, is_active: true },
    });

    res.json({ success: true, member, message: `${email} added as ${role.replace('_', ' ')}.` });
  } catch (err: any) {
    console.error('[POST /api/admin/team]', err?.message || err);
    res.status(500).json({ error: 'Failed to add admin teammate.' });
  }
});

app.patch('/api/admin/team/:userId', requireRole('super_admin'), sensitiveActionLimiter, async (req, res) => {
  const targetId = String(req.params.userId || '').trim();
  if (!UUID_RE.test(targetId)) {
    res.status(400).json({ error: 'Invalid admin user ID.' });
    return;
  }

  if (targetId === req.adminActor!.uid) {
    res.status(400).json({ error: 'You cannot modify your own super_admin role or active status.' });
    return;
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof req.body?.role === 'string') {
    if (!['super_admin', 'admin', 'support'].includes(req.body.role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    patch.role = req.body.role;
  }
  if (typeof req.body?.isActive === 'boolean') {
    patch.is_active = req.body.isActive;
  }

  try {
    const { data: updated, error } = await supabaseAdmin!
      .from('admin_users')
      .update(patch)
      .eq('user_id', targetId)
      .select('user_id, email, role, is_active, created_at, updated_at')
      .maybeSingle();

    if (error || !updated) {
      res.status(404).json({ error: error?.message || 'Admin member not found.' });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: targetId,
      targetEmail: updated.email,
      action: 'admin_team_update',
      reason: sanitizeText(req.body?.reason, 300),
      changes: patch,
    });

    res.json({ success: true, member: updated });
  } catch (err: any) {
    console.error('[PATCH /api/admin/team/:userId]', err?.message || err);
    res.status(500).json({ error: 'Failed to update admin teammate.' });
  }
});

app.delete('/api/admin/team/:userId', requireRole('super_admin'), sensitiveActionLimiter, async (req, res) => {
  const targetId = String(req.params.userId || '').trim();
  if (!UUID_RE.test(targetId)) {
    res.status(400).json({ error: 'Invalid admin user ID.' });
    return;
  }
  if (targetId === req.adminActor!.uid) {
    res.status(400).json({ error: 'You cannot remove yourself from admin_users.' });
    return;
  }

  try {
    const { data: existing } = await supabaseAdmin!
      .from('admin_users')
      .select('email, role')
      .eq('user_id', targetId)
      .maybeSingle();

    const { error } = await supabaseAdmin!.from('admin_users').delete().eq('user_id', targetId);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: targetId,
      targetEmail: existing?.email,
      action: 'admin_team_remove',
      reason: sanitizeText(req.body?.reason, 300),
      changes: { removedRole: existing?.role || null },
    });

    res.json({ success: true, message: `Removed ${existing?.email || targetId} from admin access.` });
  } catch (err: any) {
    console.error('[DELETE /api/admin/team/:userId]', err?.message || err);
    res.status(500).json({ error: 'Failed to remove admin teammate.' });
  }
});

// ============================================================================
// 6. LIVE PLATFORM HEALTH & AI MONITORING
// ============================================================================

async function probeJsonEndpoint(url: string, init?: RequestInit, timeoutMs = 8000) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...init, signal: controller.signal });
    const latencyMs = Date.now() - started;
    const data = await resp.json().catch(() => null);
    return { ok: resp.ok, status: resp.status, latencyMs, data };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - started,
      error: err?.name === 'AbortError' ? 'timeout' : err?.message || 'unreachable',
      data: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/admin/health-overview', async (req, res) => {
  const runAiProbe = req.query.testAi === 'true';

  try {
    const [
      nodeHealth,
      pyHealth,
      productsCount,
      pricesCount,
      pendingDiscCount,
      watchlistsCount,
      basketsCount,
      listsCount,
      latestPriceRow,
      aiProbe,
    ] = await Promise.all([
      probeJsonEndpoint(`${CUSTOMER_APP_URL}/api/health`),
      probeJsonEndpoint(`${CUSTOMER_APP_URL}/api/py/health`),
      supabaseAdmin!.from('products').select('id', { count: 'exact', head: true }),
      supabaseAdmin!.from('prices').select('id', { count: 'exact', head: true }),
      supabaseAdmin!.from('price_discrepancies').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabaseAdmin!.from('user_saved_products').select('id', { count: 'exact', head: true }),
      supabaseAdmin!.from('baskets').select('user_id', { count: 'exact', head: true }),
      supabaseAdmin!.from('shopping_lists').select('id', { count: 'exact', head: true }),
      supabaseAdmin!
        .from('prices')
        .select('last_updated')
        .order('last_updated', { ascending: false })
        .limit(1)
        .maybeSingle(),
      runAiProbe
        ? probeJsonEndpoint(
            `${CUSTOMER_APP_URL}/api/ai/chat`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message: 'Reply OK in 3 words.',
                basket: [],
                province: 'KwaZulu-Natal',
                loyaltyCards: {},
              }),
            },
            15000
          )
        : Promise.resolve(null),
    ]);

    res.json({
      checkedAt: new Date().toISOString(),
      customerAppUrl: CUSTOMER_APP_URL,
      services: {
        nodeBff: {
          ok: nodeHealth.ok,
          status: nodeHealth.status,
          latencyMs: nodeHealth.latencyMs,
          catalogCount: nodeHealth.data?.catalogCount ?? null,
          supabaseConnected: nodeHealth.data?.supabaseConnected ?? null,
        },
        pythonIntelligence: {
          ok: pyHealth.ok,
          status: pyHealth.status,
          latencyMs: pyHealth.latencyMs,
          geminiConfigured: pyHealth.data?.geminiConfigured ?? null,
          supabaseConfigured: pyHealth.data?.supabaseConfigured ?? null,
        },
        aiProbe: aiProbe
          ? {
              ok: aiProbe.ok,
              latencyMs: aiProbe.latencyMs,
              source: aiProbe.data?.source || 'error',
              fallbackReason: aiProbe.data?.fallbackReason || null,
            }
          : null,
      },
      database: {
        products: productsCount.count ?? 0,
        prices: pricesCount.count ?? 0,
        pendingDiscrepancies: pendingDiscCount.count ?? 0,
        savedWatches: watchlistsCount.count ?? 0,
        baskets: basketsCount.count ?? 0,
        shoppingLists: listsCount.count ?? 0,
        latestPriceSyncAt: latestPriceRow.data?.last_updated || null,
      },
    });
  } catch (err: any) {
    console.error('[GET /api/admin/health-overview]', err?.message || err);
    res.status(500).json({ error: 'Failed to collect platform health overview.' });
  }
});

// ============================================================================
// 7. SUPPORT TICKETS & HELP CENTER INBOX
// ============================================================================

app.get('/api/admin/tickets', async (req, res) => {
  try {
    const statusFilter = sanitizeText(req.query.status, 24).toLowerCase() || 'all';
    const q = sanitizeText(req.query.q, 120).toLowerCase();

    const { data: allRows, error } = await supabaseAdmin!
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const rows = allRows || [];
    const counts = {
      total: rows.length,
      open: rows.filter((r) => r.status === 'open').length,
      in_progress: rows.filter((r) => r.status === 'in_progress').length,
      resolved: rows.filter((r) => r.status === 'resolved').length,
      closed: rows.filter((r) => r.status === 'closed').length,
    };

    let filtered = rows;
    if (['open', 'in_progress', 'resolved', 'closed'].includes(statusFilter)) {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }
    if (q) {
      filtered = filtered.filter(
        (r) =>
          String(r.ticket_number || '').toLowerCase().includes(q) ||
          String(r.customer_email || '').toLowerCase().includes(q) ||
          String(r.customer_name || '').toLowerCase().includes(q) ||
          String(r.subject || '').toLowerCase().includes(q) ||
          String(r.message || '').toLowerCase().includes(q)
      );
    }

    res.json({
      tickets: filtered,
      counts,
      resendConfigured: Boolean(RESEND_API_KEY),
    });
  } catch (err: any) {
    console.error('[GET /api/admin/tickets]', err?.message || err);
    res.status(500).json({ error: 'Failed to load support tickets.' });
  }
});

app.get('/api/admin/tickets/:id', async (req, res) => {
  const ticketId = String(req.params.id || '').trim();
  if (!UUID_RE.test(ticketId)) {
    res.status(400).json({ error: 'Invalid ticket ID format.' });
    return;
  }

  try {
    const [{ data: ticket, error: ticketErr }, { data: messages }] = await Promise.all([
      supabaseAdmin!.from('support_tickets').select('*').eq('id', ticketId).maybeSingle(),
      supabaseAdmin!
        .from('support_ticket_messages')
        .select('*')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true }),
    ]);

    if (ticketErr || !ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    // Resolve linked customer account (only if non-admin customer)
    let linkedCustomerId: string | null = ticket.user_id || null;
    if (!linkedCustomerId && ticket.customer_email) {
      const { data: prof } = await supabaseAdmin!
        .from('profiles')
        .select('id')
        .ilike('email', ticket.customer_email)
        .maybeSingle();
      if (prof?.id) linkedCustomerId = prof.id;
    }
    if (linkedCustomerId && (await isAdminAccount(linkedCustomerId))) {
      linkedCustomerId = null;
    }

    res.json({
      ticket,
      messages: messages || [],
      linkedCustomerId,
      resendConfigured: Boolean(RESEND_API_KEY),
    });
  } catch (err: any) {
    console.error('[GET /api/admin/tickets/:id]', err?.message || err);
    res.status(500).json({ error: 'Failed to load ticket details.' });
  }
});

app.post('/api/admin/tickets/:id/reply', sensitiveActionLimiter, async (req, res) => {
  const ticketId = String(req.params.id || '').trim();
  if (!UUID_RE.test(ticketId)) {
    res.status(400).json({ error: 'Invalid ticket ID format.' });
    return;
  }

  const body = sanitizeText(req.body?.body, 3000);
  const sendEmail = req.body?.sendEmail !== false;
  const nextStatus = ['open', 'in_progress', 'resolved', 'closed'].includes(req.body?.nextStatus)
    ? req.body.nextStatus
    : 'in_progress';

  if (!body || body.length < 2) {
    res.status(400).json({ error: 'Reply message cannot be empty.' });
    return;
  }

  try {
    const { data: ticket, error: ticketErr } = await supabaseAdmin!
      .from('support_tickets')
      .select('*')
      .eq('id', ticketId)
      .maybeSingle();

    if (ticketErr || !ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    let emailed = false;
    let emailError: string | null = null;
    if (sendEmail && RESEND_API_KEY && EMAIL_RE.test(ticket.customer_email)) {
      const mailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: ALERT_FROM_EMAIL.replace('Price Alerts', 'Support'),
          reply_to: 'info@12links.co.za',
          to: [ticket.customer_email],
          subject: `[${ticket.ticket_number}] Re: ${ticket.subject}`,
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff;color:#111827;">
              <div style="margin-bottom:16px;">
                <span style="font-size:22px;font-weight:900;letter-spacing:-0.5px;">chuse<span style="color:#eab308;">.</span></span>
                <span style="font-size:12px;color:#6b7280;margin-left:8px;">Customer Support · ${escapeHtml(ticket.ticket_number)}</span>
              </div>
              <p style="font-size:14px;color:#111827;margin:0 0 12px;">
                Hi ${escapeHtml(ticket.customer_name || 'there')},
              </p>
              <div style="font-size:14px;color:#1f2937;line-height:1.6;white-space:pre-line;background:#f8f9fa;border:1px solid #e5e7eb;border-radius:12px;padding:16px;">
                ${escapeHtml(body)}
              </div>
              <p style="font-size:12px;color:#6b7280;margin-top:18px;">
                Ticket reference: <strong>${escapeHtml(ticket.ticket_number)}</strong> (${escapeHtml(ticket.subject)})<br />
                You can reply directly to this email or open Chuse → Settings → Help &amp; Support.
              </p>
            </div>`,
        }),
      });
      if (mailRes.ok) {
        emailed = true;
      } else {
        emailError = `Resend error (${mailRes.status})`;
      }
    }

    const nowIso = new Date().toISOString();
    const { data: insertedMsg, error: msgErr } = await supabaseAdmin!
      .from('support_ticket_messages')
      .insert({
        ticket_id: ticketId,
        sender_type: 'admin',
        sender_email: req.adminActor!.email,
        body,
        sent_via_email: emailed,
      })
      .select('*')
      .single();

    if (msgErr) {
      res.status(500).json({ error: msgErr.message });
      return;
    }

    await supabaseAdmin!
      .from('support_tickets')
      .update({
        status: nextStatus,
        assigned_admin_email: req.adminActor!.email,
        last_reply_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', ticketId);

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: ticket.user_id || undefined,
      targetEmail: ticket.customer_email,
      action: 'support_ticket_reply',
      reason: `${ticket.ticket_number}: ${ticket.subject}`,
      changes: { ticketId, nextStatus, sentViaEmail: emailed },
    });

    res.json({
      success: true,
      messageRecord: insertedMsg,
      emailed,
      emailError,
      message: emailed
        ? `Reply saved and emailed to ${ticket.customer_email}.`
        : `Reply saved to ticket ${ticket.ticket_number}.`,
    });
  } catch (err: any) {
    console.error('[POST /api/admin/tickets/:id/reply]', err?.message || err);
    res.status(500).json({ error: 'Failed to send ticket reply.' });
  }
});

app.patch('/api/admin/tickets/:id', sensitiveActionLimiter, async (req, res) => {
  const ticketId = String(req.params.id || '').trim();
  if (!UUID_RE.test(ticketId)) {
    res.status(400).json({ error: 'Invalid ticket ID format.' });
    return;
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof req.body?.status === 'string' && ['open', 'in_progress', 'resolved', 'closed'].includes(req.body.status)) {
    patch.status = req.body.status;
  }
  if (typeof req.body?.priority === 'string' && ['low', 'normal', 'high', 'urgent'].includes(req.body.priority)) {
    patch.priority = req.body.priority;
  }
  if (typeof req.body?.adminNotes === 'string') {
    patch.admin_notes = sanitizeText(req.body.adminNotes, 1000);
  }

  try {
    const { data: updated, error } = await supabaseAdmin!
      .from('support_tickets')
      .update(patch)
      .eq('id', ticketId)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      res.status(404).json({ error: error?.message || 'Support ticket not found.' });
      return;
    }

    await writeAuditLog({
      actor: req.adminActor!,
      targetUserId: updated.user_id || undefined,
      targetEmail: updated.customer_email,
      action: 'support_ticket_update',
      reason: updated.ticket_number,
      changes: patch,
    });

    res.json({ success: true, ticket: updated });
  } catch (err: any) {
    console.error('[PATCH /api/admin/tickets/:id]', err?.message || err);
    res.status(500).json({ error: 'Failed to update support ticket.' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Admin API route not found.' });
});

export default app;
