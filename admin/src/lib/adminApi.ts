import { supabase } from './supabase';
import type {
  AdminProfile,
  AdminTeamMember,
  AuditLogEntry,
  CatalogProductItem,
  CustomerDetail,
  CustomerListItem,
  DirectoryStats,
  DiscrepancyItem,
  HealthOverview,
  SupportTicket,
  SupportTicketMessage,
  WatchlistRow,
} from '../types';

async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const token = session?.access_token;
  if (!token) {
    throw new Error('Not signed in. Please sign in with your admin account.');
  }

  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }

  return payload as T;
}

export function fetchAdminMe() {
  return adminFetch<{ admin: AdminProfile; customerAppUrl: string }>('/api/admin/me');
}

export function fetchCustomers(q = '') {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  const qs = params.toString();
  return adminFetch<{ users: CustomerListItem[]; total: number; stats: DirectoryStats }>(
    `/api/admin/users${qs ? `?${qs}` : ''}`
  );
}

export function fetchCustomerDetail(userId: string) {
  return adminFetch<{ user: CustomerDetail }>(`/api/admin/users/${encodeURIComponent(userId)}`);
}

export function triggerPasswordReset(userId: string, mode: 'email' | 'link', reason: string) {
  return adminFetch<{
    success: boolean;
    mode: 'email' | 'link';
    actionLink?: string;
    message: string;
  }>(`/api/admin/users/${encodeURIComponent(userId)}/password-reset`, {
    method: 'POST',
    body: JSON.stringify({ mode, reason }),
  });
}

export function triggerLoginHelp(
  userId: string,
  action: 'confirm_email' | 'magic_link' | 'revoke_sessions',
  reason: string
) {
  return adminFetch<{
    success: boolean;
    actionLink?: string;
    message: string;
  }>(`/api/admin/users/${encodeURIComponent(userId)}/login-help`, {
    method: 'POST',
    body: JSON.stringify({ action, reason }),
  });
}

export function updateCustomerDetails(
  userId: string,
  payload: {
    email?: string;
    phone?: string;
    displayName?: string;
    province?: string;
    loyaltyCardOverride?: {
      retailerKey: string;
      verified?: boolean;
      unlink?: boolean;
    };
    reason?: string;
  }
) {
  return adminFetch<{
    success: boolean;
    message: string;
    changes: Record<string, unknown>;
  }>(`/api/admin/users/${encodeURIComponent(userId)}/details`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function requestCustomerEmailChange(userId: string, newEmail: string, reason: string) {
  return adminFetch<{
    success: boolean;
    verificationToken: string;
    newEmail: string;
    expiresInMinutes: number;
    message: string;
  }>(`/api/admin/users/${encodeURIComponent(userId)}/email-change/request`, {
    method: 'POST',
    body: JSON.stringify({ newEmail, reason }),
  });
}

export function confirmCustomerEmailChange(
  userId: string,
  payload: { newEmail: string; code: string; verificationToken: string; reason: string }
) {
  return adminFetch<{
    success: boolean;
    newEmail: string;
    message: string;
  }>(`/api/admin/users/${encodeURIComponent(userId)}/email-change/confirm`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function setCustomerAccountStatus(userId: string, suspend: boolean, reason: string) {
  return adminFetch<{ success: boolean; message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/account-status`,
    {
      method: 'POST',
      body: JSON.stringify({ suspend, reason }),
    }
  );
}

export function exportCustomerData(userId: string, reason?: string) {
  const qs = reason ? `?reason=${encodeURIComponent(reason)}` : '';
  return adminFetch<{ exportData: Record<string, unknown> }>(
    `/api/admin/users/${encodeURIComponent(userId)}/export${qs}`
  );
}

export function deleteCustomerPermanently(userId: string, reason: string) {
  return adminFetch<{ success: boolean; message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }
  );
}

export function fetchAuditLogs(limit = 80) {
  return adminFetch<{ logs: AuditLogEntry[] }>(`/api/admin/audit-logs?limit=${limit}`);
}

// Discrepancies
export function fetchDiscrepancies(status = 'all') {
  return adminFetch<{
    discrepancies: DiscrepancyItem[];
    counts: { total: number; pending: number; approved: number; rejected: number };
  }>(`/api/admin/discrepancies?status=${encodeURIComponent(status)}`);
}

export function reviewDiscrepancy(
  reportId: string,
  payload: { decision: 'approved' | 'rejected'; applyPrice?: boolean; specialDetail?: string; reason?: string }
) {
  return adminFetch<{ success: boolean; priceUpdated: boolean; message: string }>(
    `/api/admin/discrepancies/${encodeURIComponent(reportId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

// Catalog & Specials
export function fetchCatalog(params: { q?: string; category?: string; specialsOnly?: boolean; page?: number; limit?: number }) {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.category && params.category !== 'All') qs.set('category', params.category);
  if (params.specialsOnly) qs.set('specialsOnly', 'true');
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return adminFetch<{ products: CatalogProductItem[]; total: number; page: number; limit: number }>(
    `/api/admin/catalog?${qs.toString()}`
  );
}

export function updateCatalogPrice(
  productId: string,
  storeId: string,
  payload: { price: number; onSpecial: boolean; specialDetail: string; inStock: boolean; reason?: string }
) {
  return adminFetch<{ success: boolean; message: string }>(
    `/api/admin/catalog/${encodeURIComponent(productId)}/prices/${encodeURIComponent(storeId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

// Watchlists & Price Alerts
export function fetchWatchlists() {
  return adminFetch<{
    watchlists: WatchlistRow[];
    topTracked: Array<{ productId: string; productName: string; watchers: number }>;
    resendConfigured: boolean;
    stats: { totalWatches: number; alertsEnabled: number; notifiedCount: number };
  }>('/api/admin/watchlists');
}

export function updateWatchlistRow(
  rowId: string,
  payload: { emailAlertsEnabled?: boolean; targetPrice?: number | null; reason?: string }
) {
  return adminFetch<{ success: boolean; item: WatchlistRow }>(
    `/api/admin/watchlists/${encodeURIComponent(rowId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export function sendTestAlertEmail(email: string) {
  return adminFetch<{ success: boolean; message: string }>('/api/admin/watchlists/test-email', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

// Admin Team & RBAC
export function fetchAdminTeam() {
  return adminFetch<{ team: AdminTeamMember[] }>('/api/admin/team');
}

export function addAdminMember(payload: { email: string; role: AdminTeamMember['role']; reason?: string }) {
  return adminFetch<{ success: boolean; member: AdminTeamMember; message: string }>('/api/admin/team', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminMember(
  userId: string,
  payload: { role?: AdminTeamMember['role']; isActive?: boolean; reason?: string }
) {
  return adminFetch<{ success: boolean; member: AdminTeamMember }>(
    `/api/admin/team/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export function removeAdminMember(userId: string, reason?: string) {
  return adminFetch<{ success: boolean; message: string }>(
    `/api/admin/team/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }
  );
}

// Platform Health
export function fetchHealthOverview(testAi = false) {
  return adminFetch<HealthOverview>(`/api/admin/health-overview${testAi ? '?testAi=true' : ''}`);
}

// Support Tickets
export function fetchSupportTickets(status = 'all', q = '') {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (q.trim()) params.set('q', q.trim());
  return adminFetch<{
    tickets: SupportTicket[];
    counts: { total: number; open: number; in_progress: number; resolved: number; closed: number };
    resendConfigured: boolean;
  }>(`/api/admin/tickets?${params.toString()}`);
}

export function fetchSupportTicketDetail(ticketId: string) {
  return adminFetch<{
    ticket: SupportTicket;
    messages: SupportTicketMessage[];
    linkedCustomerId: string | null;
    resendConfigured: boolean;
  }>(`/api/admin/tickets/${encodeURIComponent(ticketId)}`);
}

export function replyToSupportTicket(
  ticketId: string,
  payload: { body: string; sendEmail: boolean; nextStatus: SupportTicket['status'] }
) {
  return adminFetch<{
    success: boolean;
    messageRecord: SupportTicketMessage;
    emailed: boolean;
    emailError: string | null;
    message: string;
  }>(`/api/admin/tickets/${encodeURIComponent(ticketId)}/reply`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSupportTicket(
  ticketId: string,
  payload: { status?: SupportTicket['status']; priority?: SupportTicket['priority']; adminNotes?: string }
) {
  return adminFetch<{ success: boolean; ticket: SupportTicket }>(
    `/api/admin/tickets/${encodeURIComponent(ticketId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}
