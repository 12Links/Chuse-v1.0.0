import React, { useEffect, useState } from 'react';
import {
  X,
  KeyRound,
  MailCheck,
  Link2,
  LogOut,
  Save,
  Copy,
  Check,
  ShieldBan,
  ShieldCheck,
  CreditCard,
  History,
  UserCog,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Download,
  ShieldAlert,
  Lock,
  Pencil,
  Send,
} from 'lucide-react';
import type { AdminProfile, CustomerDetail } from '../types';
import {
  confirmCustomerEmailChange,
  deleteCustomerPermanently,
  exportCustomerData,
  fetchCustomerDetail,
  requestCustomerEmailChange,
  setCustomerAccountStatus,
  triggerLoginHelp,
  triggerPasswordReset,
  updateCustomerDetails,
} from '../lib/adminApi';

const SA_PROVINCES = [
  'Gauteng',
  'KwaZulu-Natal',
  'Western Cape',
  'Eastern Cape',
  'Free State',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
];

const RETAILER_LABELS: Record<string, string> = {
  checkers: 'Checkers Xtra Savings',
  pnp: 'Pick n Pay Smart Shopper',
  woolworths: 'Woolworths WRewards',
  shoprite: 'Shoprite Xtra Savings',
  spar: 'SPAR Rewards',
  foodlovers: "Food Lover's Fresh Society",
  boxer: 'Boxer Rewards',
};

interface CustomerDrawerProps {
  userId: string;
  currentAdmin: AdminProfile;
  onClose: () => void;
  onUpdated: () => void;
}

type DrawerTab = 'login' | 'details' | 'loyalty' | 'popia' | 'history';

export function CustomerDrawer({
  userId,
  currentAdmin,
  onClose,
  onUpdated,
}: CustomerDrawerProps) {
  const canDoDestructive = currentAdmin.role === 'super_admin' || currentAdmin.role === 'admin';
  const [tab, setTab] = useState<DrawerTab>('login');
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState('');
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [generatedLink, setGeneratedLink] = useState<{ label: string; url: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Support note / ticket reference logged to audit trail
  const [reason, setReason] = useState('');

  // Editable personal details (identity fields blurred until Edit is clicked)
  const [isEditingIdentity, setIsEditingIdentity] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailVerifyToken, setEmailVerifyToken] = useState<string | null>(null);
  const [emailVerifyCode, setEmailVerifyCode] = useState('');
  const [pendingNewEmail, setPendingNewEmail] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [provinceInput, setProvinceInput] = useState('Gauteng');

  const loadCustomer = async () => {
    setLoading(true);
    try {
      const { user } = await fetchCustomerDetail(userId);
      setCustomer(user);
      setEmailInput(user.email || '');
      setPhoneInput(user.phone || '');
      setDisplayNameInput(user.displayName || '');
      setProvinceInput(user.province || 'Gauteng');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not load customer profile.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setNotice(null);
    setGeneratedLink(null);
    setReason('');
    setIsEditingIdentity(false);
    setNewEmailInput('');
    setEmailVerifyToken(null);
    setEmailVerifyCode('');
    setPendingNewEmail(null);
    void loadCustomer();
  }, [userId]);

  const handlePasswordReset = async (mode: 'email' | 'link') => {
    setBusyAction(`reset-${mode}`);
    setNotice(null);
    setGeneratedLink(null);
    try {
      const res = await triggerPasswordReset(userId, mode, reason);
      setNotice({ type: 'ok', text: res.message });
      if (res.actionLink) {
        setGeneratedLink({ label: 'One-Time Password Reset Link', url: res.actionLink });
      }
      await loadCustomer();
      onUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Password reset failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoginHelp = async (action: 'confirm_email' | 'magic_link' | 'revoke_sessions') => {
    setBusyAction(action);
    setNotice(null);
    setGeneratedLink(null);
    try {
      const res = await triggerLoginHelp(userId, action, reason);
      setNotice({ type: 'ok', text: res.message });
      if (res.actionLink) {
        setGeneratedLink({ label: 'One-Time Magic Sign-In Link', url: res.actionLink });
      }
      await loadCustomer();
      onUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Login assistance failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('save-details');
    setNotice(null);
    try {
      const res = await updateCustomerDetails(userId, {
        ...(isEditingIdentity ? { displayName: displayNameInput.trim() } : {}),
        phone: phoneInput.trim(),
        province: provinceInput,
        reason,
      });
      setNotice({ type: 'ok', text: res.message });
      await loadCustomer();
      onUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update customer details.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRequestEmailChange = async () => {
    const targetEmail = newEmailInput.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setNotice({ type: 'err', text: 'Enter a valid new email address first.' });
      return;
    }
    setBusyAction('email-change-req');
    setNotice(null);
    try {
      const res = await requestCustomerEmailChange(userId, targetEmail, reason);
      setEmailVerifyToken(res.verificationToken);
      setPendingNewEmail(res.newEmail);
      setEmailVerifyCode('');
      setNotice({ type: 'ok', text: res.message });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not send verification code.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmEmailChange = async () => {
    if (!emailVerifyToken || !pendingNewEmail) return;
    const cleanCode = emailVerifyCode.replace(/[^0-9]/g, '');
    if (cleanCode.length !== 6) {
      setNotice({ type: 'err', text: 'Enter the 6-digit verification code sent to the new email.' });
      return;
    }
    setBusyAction('email-change-confirm');
    setNotice(null);
    try {
      const res = await confirmCustomerEmailChange(userId, {
        newEmail: pendingNewEmail,
        code: cleanCode,
        verificationToken: emailVerifyToken,
        reason,
      });
      setNotice({ type: 'ok', text: res.message });
      setEmailVerifyToken(null);
      setPendingNewEmail(null);
      setEmailVerifyCode('');
      setNewEmailInput('');
      setIsEditingIdentity(false);
      await loadCustomer();
      onUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not verify new email.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoyaltyOverride = async (
    retailerKey: string,
    opts: { verified?: boolean; unlink?: boolean }
  ) => {
    setBusyAction(`loyalty-${retailerKey}`);
    setNotice(null);
    try {
      const res = await updateCustomerDetails(userId, {
        loyaltyCardOverride: { retailerKey, ...opts },
        reason,
      });
      setNotice({ type: 'ok', text: res.message });
      await loadCustomer();
      onUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not update loyalty card.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSuspend = async () => {
    if (!customer) return;
    const nextSuspend = !customer.isBanned;
    setBusyAction('account-status');
    setNotice(null);
    try {
      const res = await setCustomerAccountStatus(userId, nextSuspend, reason);
      setNotice({ type: 'ok', text: res.message });
      await loadCustomer();
      onUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not update account status.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPopia = async () => {
    if (!customer) return;
    setBusyAction('popia-export');
    setNotice(null);
    try {
      const { exportData } = await exportCustomerData(userId, reason);
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chuse-popia-export-${customer.email.replace(/[^a-z0-9]/gi, '_')}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice({ type: 'ok', text: `Downloaded POPIA JSON export for ${customer.email}.` });
      await loadCustomer();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to export customer data.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!customer) return;
    if (confirmDeleteEmail.trim().toLowerCase() !== customer.email.toLowerCase()) {
      setNotice({ type: 'err', text: 'Type the customer email exactly to confirm permanent deletion.' });
      return;
    }
    if (reason.trim().length < 4) {
      setNotice({ type: 'err', text: 'Enter a support ticket / POPIA deletion reason above before deleting.' });
      return;
    }
    setBusyAction('popia-delete');
    setNotice(null);
    try {
      await deleteCustomerPermanently(userId, reason.trim());
      onUpdated();
      onClose();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to delete customer account.' });
      setBusyAction(null);
    }
  };

  const copyLink = async () => {
    if (!generatedLink) return;
    await navigator.clipboard.writeText(generatedLink.url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {customer?.displayName || 'Customer Details'}
              </h2>
              {customer && (
                <>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      customer.emailConfirmed
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {customer.emailConfirmed ? 'Email verified' : 'Unverified email'}
                  </span>
                  {customer.isBanned && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                      Suspended
                    </span>
                  )}
                </>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{customer?.email || userId}</p>
            <p className="text-[11px] text-slate-400 font-mono mt-0.5">{userId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Support Reason Input (shared across all actions for audit trail) */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Support Ticket / Reason Note (logged to audit trail)
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer lost access to old email, verified via WhatsApp support"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15"
          />
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-slate-200 flex gap-1 overflow-x-auto">
          {[
            { id: 'login' as const, label: 'Login & Reset', icon: KeyRound },
            { id: 'details' as const, label: 'Personal Details', icon: UserCog },
            { id: 'loyalty' as const, label: 'Loyalty Cards', icon: CreditCard },
            { id: 'popia' as const, label: 'POPIA Privacy', icon: ShieldAlert },
            { id: 'history' as const, label: 'Audit Trail', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#0A0A0A] text-[#0A0A0A]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {notice && (
            <div
              className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {notice.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          {generatedLink && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-950">{generatedLink.label}</span>
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0A0A0A] text-white text-[11px] font-semibold cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedLink ? 'Copied' : 'Copy link'}
                </button>
              </div>
              <p className="text-[11px] font-mono break-all text-amber-900 bg-white/80 rounded-lg p-2 border border-amber-200">
                {generatedLink.url}
              </p>
              <p className="text-[11px] text-amber-800">
                Share this single-use link directly with the verified customer. It expires automatically after use.
              </p>
            </div>
          )}

          {loading || !customer ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading customer account...</div>
          ) : (
            <>
              {tab === 'login' && (
                <div className="space-y-4">
                  {/* Account Meta Summary */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/60">
                      <p className="text-[11px] text-slate-500">Created</p>
                      <p className="font-semibold text-slate-800 mt-0.5">
                        {new Date(customer.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/60">
                      <p className="text-[11px] text-slate-500">Last Sign-In</p>
                      <p className="font-semibold text-slate-800 mt-0.5">
                        {customer.lastSignInAt
                          ? new Date(customer.lastSignInAt).toLocaleString()
                          : 'Never signed in'}
                      </p>
                    </div>
                  </div>

                  {/* Password Reset Actions */}
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Password Reset</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Send an official reset email or generate a one-time recovery link to share over support chat.
                      </p>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handlePasswordReset('email')}
                        className="px-3.5 py-2.5 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {busyAction === 'reset-email' ? 'Sending...' : 'Send Reset Email'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handlePasswordReset('link')}
                        className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-900 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {busyAction === 'reset-link' ? 'Generating...' : 'Generate Reset Link'}
                      </button>
                    </div>
                  </div>

                  {/* Login Troubleshooting Actions */}
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Login Assistance</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Unblock customers who cannot sign in due to unconfirmed email, expired links, or stuck sessions.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={Boolean(busyAction) || customer.emailConfirmed}
                        onClick={() => handleLoginHelp('confirm_email')}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold flex items-center justify-between cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <MailCheck className="w-4 h-4 text-emerald-600" />
                          {customer.emailConfirmed
                            ? 'Email Already Verified'
                            : 'Confirm Customer Email Manually'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {busyAction === 'confirm_email' ? 'Working...' : 'Instant'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleLoginHelp('magic_link')}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold flex items-center justify-between cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Link2 className="w-4 h-4 text-blue-600" />
                          Generate One-Time Magic Login Link
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {busyAction === 'magic_link' ? 'Generating...' : 'Single-use'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleLoginHelp('revoke_sessions')}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold flex items-center justify-between cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <LogOut className="w-4 h-4 text-amber-600" />
                          Force Sign-Out All Devices
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {busyAction === 'revoke_sessions' ? 'Revoking...' : 'Clears stuck tokens'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Account Status (Suspend / Restore) */}
                  <div className="rounded-2xl border border-red-200/80 bg-red-50/40 p-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {customer.isBanned ? 'Account Suspended' : 'Account Access'}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {customer.isBanned
                          ? 'Restore sign-in access for this customer.'
                          : 'Temporarily block sign-in if the account is compromised.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyAction) || !canDoDestructive || customer.id === currentAdmin.uid}
                      onClick={handleToggleSuspend}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0 ${
                        customer.isBanned
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-red-600 hover:bg-red-700 text-white'
                      }`}
                    >
                      {customer.isBanned ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" /> Restore Account
                        </>
                      ) : (
                        <>
                          <ShieldBan className="w-3.5 h-3.5" /> Suspend
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {tab === 'details' && (
                <div className="space-y-4">
                  {/* Protected Identity Card: Name & Email blurred until Edit is clicked */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-slate-900">
                          Protected Identity Details (Locked on Client)
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Blurred until you click Edit. Changing email requires verifying the new address with a 6-digit code.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingIdentity) {
                            setIsEditingIdentity(false);
                            setDisplayNameInput(customer.displayName || '');
                            setNewEmailInput('');
                            setEmailVerifyToken(null);
                            setPendingNewEmail(null);
                            setEmailVerifyCode('');
                          } else {
                            setIsEditingIdentity(true);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                          isEditingIdentity
                            ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                            : 'bg-[#0A0A0A] text-white hover:bg-slate-800'
                        }`}
                      >
                        {isEditingIdentity ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Cancel Edit
                          </>
                        ) : (
                          <>
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </>
                        )}
                      </button>
                    </div>

                    {/* Display Name */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Display Name
                      </label>
                      <input
                        type="text"
                        readOnly={!isEditingIdentity}
                        disabled={!isEditingIdentity}
                        value={displayNameInput}
                        onChange={(e) => setDisplayNameInput(e.target.value)}
                        className={`w-full px-3 py-2.5 text-sm rounded-xl border transition-all ${
                          isEditingIdentity
                            ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15'
                            : 'border-slate-200 bg-white/80 text-slate-700 blur-[4px] select-none cursor-not-allowed'
                        }`}
                      />
                    </div>

                    {/* Current Primary Email */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Current Primary Email
                      </label>
                      <input
                        type="email"
                        readOnly
                        disabled
                        value={emailInput}
                        className={`w-full px-3 py-2.5 text-sm rounded-xl border transition-all ${
                          isEditingIdentity
                            ? 'border-slate-200 bg-slate-100 text-slate-600'
                            : 'border-slate-200 bg-white/80 text-slate-700 blur-[4px] select-none cursor-not-allowed'
                        }`}
                      />
                    </div>

                    {/* Verified New Email Replacement Flow (visible once Edit is clicked) */}
                    {isEditingIdentity && (
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-800 mb-1">
                            Change to New Email Address
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="email"
                              value={newEmailInput}
                              onChange={(e) => setNewEmailInput(e.target.value)}
                              placeholder="Enter customer's new email..."
                              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15"
                            />
                            <button
                              type="button"
                              disabled={Boolean(busyAction) || !newEmailInput.trim()}
                              onClick={() => void handleRequestEmailChange()}
                              className="px-3 py-2 rounded-xl bg-[#FFE600] hover:bg-[#F2DA00] disabled:opacity-40 text-[#0A0A0A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {busyAction === 'email-change-req'
                                ? 'Sending...'
                                : emailVerifyToken
                                  ? 'Resend Code'
                                  : 'Send Code'}
                            </button>
                          </div>
                        </div>

                        {emailVerifyToken && pendingNewEmail && (
                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <label className="block text-xs font-semibold text-emerald-800">
                              Verify New Email ({pendingNewEmail})
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={emailVerifyCode}
                                onChange={(e) =>
                                  setEmailVerifyCode(e.target.value.replace(/[^0-9]/g, ''))
                                }
                                placeholder="6-digit code"
                                className="flex-1 px-3 py-2 text-sm font-mono font-bold tracking-[0.25em] rounded-xl border border-emerald-300 bg-emerald-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200"
                              />
                              <button
                                type="button"
                                disabled={Boolean(busyAction) || emailVerifyCode.length !== 6}
                                onClick={() => void handleConfirmEmailChange()}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0"
                              >
                                {busyAction === 'email-change-confirm'
                                  ? 'Verifying...'
                                  : 'Verify & Update Email'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Phone & Province Form */}
                  <form onSubmit={handleSaveDetails} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number (SA 082... or +27...)
                      </label>
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+27821234567"
                        className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Province / Preferred Region
                      </label>
                      <select
                        value={provinceInput}
                        onChange={(e) => setProvinceInput(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15"
                      >
                        {SA_PROVINCES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={Boolean(busyAction)}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      {busyAction === 'save-details'
                        ? 'Saving changes...'
                        : isEditingIdentity
                          ? 'Save Name, Phone & Region'
                          : 'Save Phone & Region'}
                    </button>
                  </form>
                </div>
              )}

              {tab === 'loyalty' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Customers cannot self-verify loyalty cards on the client app. Use these controls to verify or unlink cards after confirming ownership.
                  </p>
                  {Object.entries(RETAILER_LABELS).map(([key, label]) => {
                    const isLinked = Boolean(customer.loyaltyCards?.[key]);
                    const detail = customer.loyaltyCardDetails?.[key];
                    const isVerified = Boolean(detail?.verified);

                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">{label}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {isLinked
                              ? `${detail?.maskedLast4 || 'Linked'}${isVerified ? ' · Verified' : ' · Pending verification'}`
                              : 'Not linked'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() => handleLoyaltyOverride(key, { verified: !isVerified })}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              isVerified
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {isVerified ? 'Mark Pending' : 'Verify Card'}
                          </button>
                          {isLinked && (
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => handleLoyaltyOverride(key, { unlink: true })}
                              title="Unlink card"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === 'popia' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">POPIA Data Subject Export</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Downloads a complete JSON archive of this customer&apos;s auth metadata, profile,
                        saved baskets, shopping lists, price watches, discrepancy reports, and support history.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleExportPopia()}
                      className="px-4 py-2.5 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {busyAction === 'popia-export' ? 'Exporting JSON...' : 'Download Customer Data (JSON)'}
                    </button>
                  </div>

                  <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-red-900">Permanent Account Deletion</h3>
                      <p className="text-xs text-red-700 mt-0.5">
                        Permanently erases this customer from Supabase Auth, profiles, baskets, shopping lists,
                        price alerts, and stored avatars. This action cannot be undone.
                      </p>
                    </div>

                    {!canDoDestructive ? (
                      <p className="text-xs text-red-700 font-medium">
                        Only <strong>admin</strong> or <strong>super_admin</strong> roles can permanently delete accounts.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        <input
                          type="email"
                          value={confirmDeleteEmail}
                          onChange={(e) => setConfirmDeleteEmail(e.target.value)}
                          placeholder={`Type ${customer.email} to confirm`}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-red-200 bg-white focus:outline-none focus:ring-2 focus:ring-red-200"
                        />
                        <button
                          type="button"
                          disabled={
                            Boolean(busyAction) ||
                            customer.id === currentAdmin.uid ||
                            confirmDeleteEmail.trim().toLowerCase() !== customer.email.toLowerCase()
                          }
                          onClick={() => void handlePermanentDelete()}
                          className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {busyAction === 'popia-delete'
                            ? 'Permanently deleting...'
                            : 'Permanently Delete Customer Account'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'history' && (
                <div className="space-y-3">
                  {customer.auditLogs.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">
                      No admin actions recorded for this customer yet.
                    </p>
                  ) : (
                    customer.auditLogs.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-slate-200 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                            {entry.action}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(entry.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">By {entry.admin_email}</p>
                        {entry.reason && (
                          <p className="text-xs text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5">
                            Note: {entry.reason}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
