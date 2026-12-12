import { supabase } from './supabase';
import type {
  AdminProfile,
  AuditLogEntry,
  CustomerDetail,
  CustomerListItem,
  DirectoryStats,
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

export function setCustomerAccountStatus(userId: string, suspend: boolean, reason: string) {
  return adminFetch<{ success: boolean; message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/account-status`,
    {
      method: 'POST',
      body: JSON.stringify({ suspend, reason }),
    }
  );
}

export function fetchAuditLogs(limit = 60) {
  return adminFetch<{ logs: AuditLogEntry[] }>(`/api/admin/audit-logs?limit=${limit}`);
}
