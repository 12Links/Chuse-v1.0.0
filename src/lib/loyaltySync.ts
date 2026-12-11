import type { LoyaltyCardRecord, LoyaltyRetailerKey } from '../types';
import { supabase, isSupabaseConfigured } from './supabase';

const WALLET_STORAGE_KEY = 'chuse_loyalty_wallet_v2';

export interface PersistedLoyaltyWallet {
  loyaltyCards: Record<LoyaltyRetailerKey, boolean>;
  loyaltyCardDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>;
  updatedAt: string;
}

export const EMPTY_LOYALTY_CARDS: Record<LoyaltyRetailerKey, boolean> = {
  checkers: false,
  pnp: false,
  woolworths: false,
  shoprite: false,
  spar: false,
  foodlovers: false,
  boxer: false,
};

export function loadLocalLoyaltyWallet(): PersistedLoyaltyWallet {
  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) {
      return { loyaltyCards: { ...EMPTY_LOYALTY_CARDS }, loyaltyCardDetails: {}, updatedAt: '' };
    }
    const parsed = JSON.parse(raw);
    return {
      loyaltyCards: { ...EMPTY_LOYALTY_CARDS, ...(parsed?.loyaltyCards || {}) },
      loyaltyCardDetails: parsed?.loyaltyCardDetails || {},
      updatedAt: parsed?.updatedAt || '',
    };
  } catch {
    return { loyaltyCards: { ...EMPTY_LOYALTY_CARDS }, loyaltyCardDetails: {}, updatedAt: '' };
  }
}

export function saveLocalLoyaltyWallet(
  loyaltyCards: Record<LoyaltyRetailerKey, boolean>,
  loyaltyCardDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>
): PersistedLoyaltyWallet {
  const payload: PersistedLoyaltyWallet = {
    loyaltyCards: { ...EMPTY_LOYALTY_CARDS, ...loyaltyCards },
    loyaltyCardDetails: { ...loyaltyCardDetails },
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
  return payload;
}

export async function syncWalletToSupabase(
  loyaltyCards: Record<LoyaltyRetailerKey, boolean>,
  loyaltyCardDetails: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>
): Promise<boolean> {
  saveLocalLoyaltyWallet(loyaltyCards, loyaltyCardDetails);
  if (!isSupabaseConfigured) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) return false;
    const { error } = await supabase.auth.updateUser({
      data: {
        loyaltyCards,
        loyaltyCardDetails,
        loyaltyUpdatedAt: new Date().toISOString(),
      },
    });
    return !error;
  } catch {
    return false;
  }
}

export async function hydrateWalletFromSupabase(): Promise<PersistedLoyaltyWallet | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getUser();
    const meta = data?.user?.user_metadata;
    if (meta?.loyaltyCards || meta?.loyaltyCardDetails) {
      const merged = saveLocalLoyaltyWallet(
        meta.loyaltyCards || {},
        meta.loyaltyCardDetails || {}
      );
      return merged;
    }
    return null;
  } catch {
    return null;
  }
}
