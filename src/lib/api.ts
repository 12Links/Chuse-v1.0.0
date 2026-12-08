import { supabase, isSupabaseConfigured } from './supabase';

export const PRODUCTION_APP_URL = 'https://chuse-chi.vercel.app';

function resolveApiBaseUrl(): string {
  const envBase = (import.meta as any)?.env?.VITE_API_BASE_URL;
  if (typeof envBase === 'string' && envBase.trim()) {
    return envBase.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    // Capacitor Android/iOS WebView or file:// builds need the hosted Vercel API origin
    if (
      protocol === 'capacitor:' ||
      protocol === 'file:' ||
      (protocol === 'https:' && hostname === 'localhost')
    ) {
      return PRODUCTION_APP_URL;
    }
  }
  return '';
}

const API_BASE_URL = resolveApiBaseUrl();

/**
 * Make an authenticated request to the backend API with Supabase access token
 */
export async function apiRequest(
  endpoint: string,
  options: RequestInit = {}
): Promise<any> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token =
      session?.access_token ||
      localStorage.getItem('supabase_token') ||
      localStorage.getItem('sa_access_token');

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    let response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // If relative request hit a static SPA shell or failed locally, retry against production Vercel API
    if (
      !API_BASE_URL &&
      (!response.ok || response.headers.get('content-type')?.includes('text/html'))
    ) {
      response = await fetch(`${PRODUCTION_APP_URL}${endpoint}`, {
        ...options,
        headers,
      });
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || error.error || `API error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('API request failed:', error);
    throw error;
  }
}

/**
 * Sync user profile with backend after Supabase authentication
 */
export async function syncUserProfile(uid: string, userProfile: any): Promise<any> {
  return apiRequest('/api/v1/auth/sync-profile', {
    method: 'POST',
    body: JSON.stringify(userProfile),
  });
}

/**
 * Register a new user with the backend
 */
export async function registerUser(
  uid: string,
  email: string,
  displayName: string,
  province: string
): Promise<any> {
  return fetch(`${API_BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      uid,
      email,
      displayName,
      loyaltyCards: {
        checkers: false,
        pnp: false,
        woolworths: false,
        shoprite: false,
        spar: false,
        foodlovers: false,
        boxer: false,
      },
      preferredStoreLocation: province,
    }),
  }).then(res => {
    if (!res.ok) throw new Error(`Registration failed: ${res.status}`);
    return res.json();
  });
}

/**
 * Get current user profile from backend
 */
export async function getCurrentUserProfile(): Promise<any | null> {
  try {
    return await apiRequest('/api/v1/users/me', {
      method: 'GET',
    });
  } catch (error: any) {
    if (error?.message?.includes('404')) {
      return null;
    }
    throw error;
  }
}

/**
 * Update user profile, loyalty cards, and preferences on backend
 */
export async function updateUserProfile(updates: {
  displayName?: string;
  email?: string;
  avatarUrl?: string;
  loyaltyCards?: Record<string, boolean>;
  loyaltyCardDetails?: Record<string, any>;
  preferences?: Record<string, any>;
  preferredStoreLocation?: string;
}): Promise<any> {
  return apiRequest('/api/v1/users/me', {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

/**
 * Upload and persist a real user profile avatar image
 */
export async function uploadUserAvatar(
  imageDataUrl: string,
  fileName?: string
): Promise<{ avatarUrl: string }> {
  return apiRequest('/api/v1/users/me/avatar', {
    method: 'POST',
    body: JSON.stringify({ imageDataUrl, fileName }),
  });
}

/**
 * Step 1: Validate South African loyalty card barcode / mobile number / SA ID
 * and trigger 6-digit email OTP verification (or unlink an existing card)
 */
interface PendingLoyaltyVerification {
  retailerKey: string;
  rawIdentifier: string;
  credentialType: 'barcode' | 'sa_id';
  nickname: string;
  email: string;
}
const pendingLoyaltyVerifications = new Map<string, PendingLoyaltyVerification>();

export async function submitLoyaltyCardForOtp(payload: {
  retailerKey: string;
  rawIdentifier?: string;
  credentialType?: 'barcode' | 'sa_id';
  nickname?: string;
  action?: 'link' | 'unlink';
  userEmail?: string;
  userDisplayName?: string;
}): Promise<any> {
  if (payload.action === 'unlink') {
    pendingLoyaltyVerifications.delete(payload.retailerKey);
    if (isSupabaseConfigured) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const nextCards = { ...(user.user_metadata?.loyaltyCards || {}), [payload.retailerKey]: false };
        const nextDetails = { ...(user.user_metadata?.loyaltyCardDetails || {}) };
        delete nextDetails[payload.retailerKey];
        await supabase.auth.updateUser({ data: { loyaltyCards: nextCards, loyaltyCardDetails: nextDetails } });
        return { loyaltyCards: nextCards, loyaltyCardDetails: nextDetails };
      }
    }
    return { loyaltyCards: { [payload.retailerKey]: false } };
  }

  const targetEmail = (payload.userEmail || '').trim();
  if (!targetEmail || !targetEmail.includes('@')) {
    throw new Error('Add a valid email address in your Profile tab before linking a loyalty card.');
  }

  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.');
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: targetEmail,
    options: { shouldCreateUser: true },
  });

  if (error) {
    throw new Error(error.message || 'Could not send verification email via Supabase.');
  }

  const digits = (payload.rawIdentifier || '').replace(/[^0-9]/g, '');
  pendingLoyaltyVerifications.set(payload.retailerKey, {
      retailerKey: payload.retailerKey,
      rawIdentifier: digits,
      credentialType: payload.credentialType || 'barcode',
      nickname: payload.nickname || '',
      email: targetEmail,
    });

  return {
    emailNotification: {
      previewMessage: `A 6-digit verification code was sent directly to ${targetEmail}. Check your inbox (and spam folder).`,
    },
  };
}

export async function verifyLoyaltyCardOtp(
  retailerKey: string,
  otpCode: string
): Promise<any> {
  const pending = pendingLoyaltyVerifications.get(retailerKey);
  if (!pending) {
    throw new Error('Verification session expired. Please click Send verification code again.');
  }
  const { data, error } = await supabase.auth.verifyOtp({
    email: pending.email,
    token: otpCode.trim(),
    type: 'email',
  });

  if (error) {
    throw new Error(error.message || 'Invalid or expired 6-digit code. Please check your email and try again.');
  }

  const digits: string = pending.rawIdentifier || '';
  const last4 = digits.slice(-4);
  const record = {
    retailerKey,
    credentialType: pending.credentialType,
    maskedLast4: `???? ${last4}`,
    barcodeDigits: pending.credentialType === 'barcode' ? digits : undefined,
    nickname: pending.nickname || undefined,
    verifiedAt: new Date().toISOString(),
  };

  const existingMeta = data?.user?.user_metadata || {};
  const nextCards = { ...(existingMeta.loyaltyCards || {}), [retailerKey]: true };
  const nextDetails = { ...(existingMeta.loyaltyCardDetails || {}), [retailerKey]: record };

  await supabase.auth.updateUser({
    data: {
      loyaltyCards: nextCards,
      loyaltyCardDetails: nextDetails,
    },
  });

  pendingLoyaltyVerifications.delete(retailerKey);
  return {
    loyaltyCards: nextCards,
    loyaltyCardDetails: nextDetails,
  };
}

export async function sendBackendTestAlert(
  province: string,
  loyaltyCards: Record<string, boolean>
): Promise<{ title: string; body: string; storeId: string; productId: string }> {
  return apiRequest('/api/v1/notifications/test-alert', {
    method: 'POST',
    body: JSON.stringify({ province, loyaltyCards }),
  });
}

/**
 * Sync the current basket to the backend
 */
export async function syncBasket(
  items: Array<{ productId: string; quantity: number }>
): Promise<any> {
  return apiRequest('/api/v1/basket/sync', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

/**
 * Perform login - sync profile with backend after Supabase login
 */
export async function loginUser(uid: string, email: string): Promise<any> {
  return apiRequest('/api/v1/auth/sync-profile', {
    method: 'POST',
    body: JSON.stringify({ uid, email }),
  });
}