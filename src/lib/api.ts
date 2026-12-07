import { supabase } from './supabase';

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
export async function submitLoyaltyCardForOtp(payload: {
  retailerKey: string;
  rawIdentifier?: string;
  credentialType?: 'barcode' | 'sa_id';
  nickname?: string;
  action?: 'link' | 'unlink';
  userEmail?: string;
  userDisplayName?: string;
}): Promise<any> {
  return apiRequest('/api/v1/users/me/loyalty-cards', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

/**
 * Step 2: Verify the 6-digit email OTP code to activate member-only loyalty discounts
 */
export async function verifyLoyaltyCardOtp(
  retailerKey: string,
  otpCode: string
): Promise<any> {
  return apiRequest('/api/v1/users/me/loyalty-cards/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ retailerKey, otpCode }),
  });
}

/**
 * Dispatch a live backend-grounded price drop alert
 */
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