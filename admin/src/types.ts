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
}
