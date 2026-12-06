import type { LoyaltyRetailerKey, StoreId } from '../../types';
import { getSafeHttpsAvatarUrl, isValidatedDataImage } from '../../components/ui/SafeAvatar';

export type SettingsTabId = 'profile' | 'location' | 'loyalty' | 'budget' | 'alerts';

export interface LoyaltyProgramMeta {
  key: LoyaltyRetailerKey;
  storeId: StoreId;
  storeName: string;
  label: string;
  fullTitle: string;
  accentHex: string;
  tintClass: string;
  placeholder: string;
  digitHint: string;
}

export const LOYALTY_PROGRAMS: LoyaltyProgramMeta[] = [
  {
    key: 'checkers',
    storeId: 'checkers',
    storeName: 'Checkers',
    label: 'Xtra Savings',
    fullTitle: 'Checkers Xtra Savings',
    accentHex: '#007A78',
    tintClass: 'border-l-[#007A78] bg-teal-50/35 dark:bg-teal-950/20',
    placeholder: 'e.g. 6009612345678',
    digitHint: '13-digit SA barcode (starts with 600)',
  },
  {
    key: 'pnp',
    storeId: 'pnp',
    storeName: 'Pick n Pay',
    label: 'Smart Shopper',
    fullTitle: 'Pick n Pay Smart Shopper',
    accentHex: '#0B2B6B',
    tintClass: 'border-l-[#0B2B6B] bg-blue-50/35 dark:bg-blue-950/20',
    placeholder: 'e.g. 6001012345678',
    digitHint: '13-digit barcode (600...) or 16-digit card',
  },
  {
    key: 'woolworths',
    storeId: 'woolworths',
    storeName: 'Woolworths',
    label: 'WRewards',
    fullTitle: 'Woolworths WRewards',
    accentHex: '#18181B',
    tintClass: 'border-l-slate-900 dark:border-l-slate-300 bg-slate-100/50 dark:bg-slate-800/40',
    placeholder: 'e.g. 6001512345678',
    digitHint: '13-digit WRewards barcode or 16-digit card',
  },
  {
    key: 'shoprite',
    storeId: 'shoprite',
    storeName: 'Shoprite',
    label: 'Xtra Savings',
    fullTitle: 'Shoprite Xtra Savings',
    accentHex: '#DC2626',
    tintClass: 'border-l-[#DC2626] bg-red-50/30 dark:bg-red-950/20',
    placeholder: 'e.g. 6009812345678',
    digitHint: '13-digit SA barcode (600...) or 10-digit SA mobile',
  },
  {
    key: 'spar',
    storeId: 'spar',
    storeName: 'SPAR',
    label: 'SPAR Rewards',
    fullTitle: 'SPAR Rewards',
    accentHex: '#15803D',
    tintClass: 'border-l-[#15803D] bg-emerald-50/35 dark:bg-emerald-950/20',
    placeholder: 'e.g. 0821234567 or 6009...',
    digitHint: '10-digit SA mobile number or 13-digit barcode',
  },
  {
    key: 'foodlovers',
    storeId: 'foodlovers',
    storeName: "Food Lover's Market",
    label: 'Fresh Society',
    fullTitle: "Food Lover's Market",
    accentHex: '#B45309',
    tintClass: 'border-l-[#B45309] bg-amber-50/35 dark:bg-amber-950/20',
    placeholder: 'e.g. 0721234567 or 600...',
    digitHint: '10-digit SA mobile or 13-digit Fresh Society barcode',
  },
  {
    key: 'boxer',
    storeId: 'boxer',
    storeName: 'Boxer',
    label: 'Boxer Rewards',
    fullTitle: 'Boxer Rewards',
    accentHex: '#B91C1C',
    tintClass: 'border-l-[#B91C1C] bg-rose-50/30 dark:bg-rose-950/20',
    placeholder: 'e.g. 0611234567 or 600...',
    digitHint: '10-digit SA mobile or 13-digit Boxer barcode',
  },
];

export const STORE_DISPLAY_NAMES: Record<StoreId, string> = {
  woolworths: 'Woolworths',
  checkers: 'Checkers',
  pnp: 'Pick n Pay',
  shoprite: 'Shoprite',
  foodlovers: "Food Lover's Market",
  boxer: 'Boxer',
  spar: 'SPAR',
};

export const DIETARY_OPTIONS = [
  { id: 'halal', label: 'Halaal' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'gluten-free', label: 'Gluten-Free' },
  { id: 'diabetic-friendly', label: 'Diabetic-Friendly' },
  { id: 'dairy-free', label: 'Dairy-Free' },
];

export const DEFAULT_GUEST_AVATAR =
  'https://api.dicebear.com/7.x/pixel-art/svg?seed=chuse-member';

export function sanitizeSafeImageUrl(rawUrl: string | undefined | null): string {
  if (isValidatedDataImage(rawUrl)) {
    return rawUrl.trim();
  }
  return getSafeHttpsAvatarUrl(rawUrl);
}

export async function processAvatarFileToCanvas(
  file: File,
  targetCanvas: HTMLCanvasElement | null
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = targetCanvas || document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/webp', 0.86));
      };
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
