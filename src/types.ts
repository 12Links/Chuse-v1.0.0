export type StoreId = 'checkers' | 'woolworths' | 'pnp' | 'shoprite' | 'foodlovers' | 'boxer' | 'spar';

export interface Store {
  id: StoreId;
  name: string;
  logoColor: string;
  borderColor: string;
  accentBg: string;
  description: string;
  rating: number;
  logoUrl?: string; // High-resolution official store branding logo
}

export interface StorePrice {
  storeId: StoreId;
  price: number;
  originalPrice?: number;
  onSpecial?: boolean;
  specialDetail?: string;
  promoType?: string;
  requiredQty?: number;
  bundlePrice?: number;
  promoUnitPrice?: number;
  requiresCard?: boolean;
  validUntil?: string;
  isEstimated?: boolean;
  inStock: boolean;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: string; // e.g., "700g", "2L", "18 Pack", "1kg", "Each"
  image?: string; // We can use abstract icon names from Lucide or beautiful designs
  imageUrl?: string; // High-resolution supermarket packaging images
  prices: StorePrice[]; // Store specific prices
  isPopular?: boolean;
  barcode?: string;
  isAgeRestricted?: boolean;
}

export interface BasketItem {
  productId: string;
  quantity: number;
}

export interface CustomProduct {
  id: string;
  name: string;
  category: string;
  unit: string;
  prices: { [key in StoreId]?: number }; // user-input prices
}

export type LoyaltyRetailerKey =
  | 'checkers'
  | 'pnp'
  | 'woolworths'
  | 'shoprite'
  | 'spar'
  | 'foodlovers'
  | 'boxer';

export interface LoyaltyCardRecord {
  retailerKey?: LoyaltyRetailerKey;
  maskedLast4: string;
  barcodeDigits?: string;
  credentialType?: 'barcode' | 'sa_id';
  nickname?: string;
  linkedAt?: string;
  verifiedAt?: string;
  verified?: boolean;
  verificationStatus?: 'pending_otp' | 'verified';
}

export interface UserPreferences {
  preferredStores: Record<StoreId, boolean>;
  notifyPriceDrops: boolean;
  prioritizeLoyaltySpecials: boolean;
    monthlyBudgetZar?: number;
    minDropAlertPercent?: number;
    householdSize?: number;
    dietaryTags?: string[];
}

export interface UserProfile {
  displayName: string;
  email: string;
  avatarUrl?: string;
  preferredStoreLocation: string;
  loyaltyCards: {
    checkers: boolean;
    pnp: boolean;
    woolworths: boolean;
    shoprite: boolean;
    spar: boolean;
    foodlovers?: boolean;
    boxer?: boolean;
  };
  loyaltyCardDetails?: Partial<Record<LoyaltyRetailerKey, LoyaltyCardRecord>>;
  preferences?: UserPreferences;
  isGuest?: boolean;
}

export interface ReceiptItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  bestPrice: number;
  bestStoreId: StoreId;
  bestStoreName: string;
  highestPrice: number;
  lineTotal: number;
  savingsTotal: number;
}

export interface ReceiptStoreGroup {
  storeId: StoreId;
  storeName: string;
  items: ReceiptItem[];
  subtotal: number;
}

export interface ChuseReceipt {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  province: string;
  items: ReceiptItem[];
  storeGroups: ReceiptStoreGroup[];
  totalItemCount: number;
  optimizedTotal: number;
  singleStoreBaselineTotal: number;
  totalSavings: number;
  savingsPercentage: number;
}

export type PriceTimingStatus = 'buy' | 'fair' | 'wait';

export interface StapleTimingAnalysis {
  productId: string;
  status: PriceTimingStatus;
  badgeLabel: string;
  headline: string;
  explanation: string;
  currentBestPrice: number;
  bestStoreId: StoreId;
  bestStoreName: string;
  thirtyDayMin: number;
  thirtyDayAvg: number;
  thirtyDayMax: number;
  diffFromAvgPercent: number; // e.g. -12.5% or +8.2%
  savingsOpportunity: number; // potential savings vs 30-day high or average
  isSpecial: boolean;
  specialDetail?: string;
  isStaple: boolean;
  recommendedAction: string;
  flyerCycleNote: string;
}
