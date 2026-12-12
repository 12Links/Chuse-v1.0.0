import React, { useEffect, useState } from 'react';
import { KeyRound, Mail, ShieldAlert, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const DEFAULT_ADMIN_EMAIL = 'info@12links.co.za';

interface AdminLoginProps {
  authError: string | null;
  onSignedIn: () => void;
}

export function AdminLogin({ authError, onSignedIn }: AdminLoginProps) {
  const [email, setEmail] = useState(DEFAULT_ADMIN_EMAIL);
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const sendOneTimeCode = async (targetEmail: string) => {
    setError(null);
    setNotice(null);
    const cleaned = targetEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Enter a valid admin email address.');
      return;
    }

    setLoading(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleaned,
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        if (otpError.message?.toLowerCase().includes('signups not allowed')) {
          throw new Error('This email is not registered as an admin account.');
        }
        throw otpError;
      }
      setOtpSent(true);
      setOtpCode('');
      setCooldown(30);
      setNotice(`We sent a 6-digit sign-in code to ${cleaned}.`);
    } catch (err: any) {
      setError(err?.message || 'Could not send one-time code.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOneTimeCode(email);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanToken = otpCode.replace(/[^0-9]/g, '');
    if (cleanToken.length < 6 || cleanToken.length > 8) {
      setError('Enter the 6-digit code from your email.');
      return;
    }

    setLoading(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: cleanToken,
        type: 'email',
      });
      if (verifyError) {
        throw verifyError;
      }
      onSignedIn();
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired one-time code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F8F9FA]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-2xl font-extrabold font-display tracking-tight text-[#0A0A0A]">
              chuse<span className="text-[#FFE600]">.</span>
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0A0A0A] text-white">
              Admin
            </span>
          </div>
          <h1 className="text-lg font-bold text-slate-900">Customer Support Portal</h1>
          <p className="text-xs text-slate-500 mt-1">
            Passwordless sign-in — enter your authorized admin email to receive a one-time
            verification code.
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              <code>VITE_SUPABASE_URL</code> or <code>VITE_SUPABASE_ANON_KEY</code> is not configured.
            </span>
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {(authError || error) && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error || authError}</span>
          </div>
        )}

        {!otpSent ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="info@12links.co.za"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15 focus:border-[#0A0A0A]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>{loading ? 'Sending code...' : 'Send One-Time Code'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  6-Digit One-Time Code
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Change email
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={8}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="123456"
                  className="w-full pl-9 pr-3 py-2.5 text-base tracking-[0.25em] font-mono font-bold rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15 focus:border-[#0A0A0A]"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Code sent to <strong className="text-slate-600">{email.trim().toLowerCase()}</strong>
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>{loading ? 'Verifying code...' : 'Verify & Sign In'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            <button
              type="button"
              disabled={loading || cooldown > 0}
              onClick={() => void sendOneTimeCode(email)}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend one-time code'}
            </button>
          </form>
        )}

        <p className="mt-5 text-[11px] text-slate-400 text-center">
          Every support action is verified server-side and logged in <code>admin_audit_logs</code>.
        </p>
      </div>
    </div>
  );
}
