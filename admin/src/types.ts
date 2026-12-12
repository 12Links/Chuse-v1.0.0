export interface AdminProfile {
  uid: string;
  email: string;
  role: 'super_admin' | 'admin' | 'support';
}

export interface CustomerListItem {
  id: string;
  email: string;
  phone: string;
  displayName: string;
  province: string;
  emailConfirmed: boolean;
  emailConfirmedAt: string | null;
  isBanned: boolean;
  bannedUntil: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  providers: string[];
  linkedCardsCount: number;
  savedProductsCount: number;
  adminRole: string | null;
}

export interface LoyaltyCardDetail {
  maskedLast4?: string;
  barcodeDigits?: string;
  credentialType?: string;
  nickname?: string;
  linkedAt?: string;
  verified?: boolean;
  verificationStatus?: string;
}

export interface AuditLogEntry {
  id: string;
  admin_user_id?: string;
  admin_email: string;
  target_user_id?: string | null;
  target_email?: string | null;
  action: string;
  reason?: string | null;
  changes?: Record<string, unknown>;
  created_at: string;
}

export interface CustomerDetail {
  id: string;
  email: string;
  phone: string;
  displayName: string;
  province: string;
  avatarUrl: string | null;
  emailConfirmed: boolean;
  emailConfirmedAt: string | null;
  isBanned: boolean;
  bannedUntil: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  providers: string[];
  loyaltyCards: Record<string, boolean>;
  loyaltyCardDetails: Record<string, LoyaltyCardDetail>;
  savedProducts: Array<{
    id: string;
    product_id: string;
    product_name: string | null;
    last_known_price: number | null;
    email_alerts_enabled: boolean;
    updated_at: string;
  }>;
  auditLogs: AuditLogEntry[];
}

export interface DirectoryStats {
  totalUsers: number;
  unverifiedCount: number;
  suspendedCount: number;
  adminStaffCount?: number;
}

export interface SupportTicket {
  id: string;
  ticket_number: string;
  user_id: string | null;
  customer_email: string;
  customer_name: string | null;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assigned_admin_email: string | null;
  admin_notes: string | null;
  last_reply_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupportTicketMessage {
  id: string;
  ticket_id: string;
  sender_type: 'customer' | 'admin' | 'system';
  sender_email: string;
  body: string;
  sent_via_email: boolean;
  created_at: string;
}

export interface DiscrepancyItem {
  id: string;
  user_id: string | null;
  product_id: string | null;
  product_name: string;
  store_id: string;
  reported_price: number;
  current_catalog_price: number | null;
  current_on_special: boolean;
  shelf_photo_url: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  created_at: string;
}

export interface CatalogPriceRow {
  id?: number;
  product_id: string;
  store_id: string;
  price: number;
  on_special: boolean;
  special_detail: string;
  in_stock: boolean;
  last_updated?: string;
}

export interface CatalogProductItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  barcode: string | null;
  image_url: string | null;
  is_popular: boolean;
  is_age_restricted?: boolean;
  prices: CatalogPriceRow[];
}

export interface WatchlistRow {
  id: string;
  user_id: string;
  email: string;
  product_id: string;
  product_name: string | null;
  last_known_price: number | null;
  target_price: number | null;
  email_alerts_enabled: boolean;
  last_notified_at: string | null;
  updated_at: string;
}

export interface AdminTeamMember {
  user_id: string;
  email: string;
  role: 'super_admin' | 'admin' | 'support';
  is_active: boolean;
  created_at: string;
  updated_at: string;
  lastSignInAt?: string | null;
  emailConfirmed?: boolean;
}

export interface HealthOverview {
  checkedAt: string;
  customerAppUrl: string;
  services: {
    nodeBff: {
      ok: boolean;
      status: number;
      latencyMs: number;
      catalogCount: number | null;
      supabaseConnected: boolean | null;
    };
    pythonIntelligence: {
      ok: boolean;
      status: number;
      latencyMs: number;
      geminiConfigured: boolean | null;
      supabaseConfigured: boolean | null;
    };
    aiProbe: {
      ok: boolean;
      latencyMs: number;
      source: string;
      fallbackReason: string | null;
    } | null;
  };
  database: {
    products: number;
    prices: number;
    pendingDiscrepancies: number;
    savedWatches: number;
    baskets: number;
    shoppingLists: number;
    latestPriceSyncAt: string | null;
  };
}
