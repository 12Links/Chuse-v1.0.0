import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { ArrowRight, Mail, Lock, Eye, EyeOff, Loader2, KeyRound, LifeBuoy } from 'lucide-react';
import { UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { SAMSUNG_EASE } from '../lib/motion';
import { HelpSupportModal } from './HelpSupportModal';

interface SignInFormProps {
  onToggleForm: () => void;
  setUser?: (user: UserProfile | null) => void;
}

export function SignInForm({ onToggleForm, setUser }: SignInFormProps) {
  const [authMethod, setAuthMethod] = useState<'password' | 'otp'>('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const navigate = useNavigate();

  const finalizeSession = (user: any, _session: any) => {
    const meta = user?.user_metadata || {};

    const fallbackProfile: UserProfile = {
      displayName:
        meta.displayName || meta.full_name || user?.email?.split('@')[0] || 'Member',
      email: user?.email || email,
      avatarUrl:
        meta.avatar_url ||
        `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(user?.id || 'chuse-member')}`,
      loyaltyCards: meta.loyaltyCards || {
        checkers: false,
        pnp: false,
        woolworths: false,
        shoprite: false,
        spar: false,
        foodlovers: false,
        boxer: false,
      },
      loyaltyCardDetails: meta.loyaltyCardDetails || {},
      preferredStoreLocation: meta.province || 'Gauteng',
    };
    if (setUser) setUser(fallbackProfile);
    navigate('/');
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setIsLoading(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        if (otpError.message?.toLowerCase().includes('signups not allowed')) {
          throw new Error('No account found with this email. Switch to "Create account" first.');
        }
        throw otpError;
      }
      setOtpSent(true);
      setNotice(`We sent a 6-digit verification code to ${email.trim()}.`);
    } catch (err: any) {
      setError(err.message || 'Could not send verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanToken = otpCode.replace(/[^0-9]/g, '');
    if (cleanToken.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setIsLoading(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: cleanToken,
        type: 'email',
      });
      if (verifyError) throw verifyError;
      finalizeSession(data.user, data.session);
    } catch (err: any) {
      setError(err.message || 'Invalid or expired 6-digit code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (!email || !password) {
      setError('Please enter both email and password.');
      setIsLoading(false);
      return;
    }

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) throw signInError;
      finalizeSession(data.user, data.session);
    } catch (err: any) {
      if (err.message?.includes('Invalid login credentials') || err.status === 400) {
        setError('Invalid email or password.');
      } else {
        setError(err.message || 'An error occurred during sign-in.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError('');
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (oauthError) throw oauthError;
    } catch (err: any) {
      setError(err.message || 'Google Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full font-sans">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight font-display">
          Welcome back
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
          Sync your saved baskets, lists, and loyalty wallet across devices.
        </p>
      </div>

      <div className="space-y-4">
        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          className="w-full h-11 text-sm font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)] active:scale-[0.99] rounded-xl transition-all cursor-pointer"
          onClick={handleGoogleSignIn}
        >
          <svg className="w-4 h-4 mr-2 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          Continue with Google
        </Button>

        <div className="relative py-0.5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--border-subtle)]" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="px-3 bg-[var(--surface-elevated)] text-[var(--text-secondary)] font-medium">
              or sign in with email
            </span>
          </div>
        </div>

        {/* Spring-Animated Toggle between 6-Digit Email Code and Password */}
        <div className="relative grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--surface-muted)]">
          {(
            [
              { id: 'otp' as const, label: '6-digit email code' },
              { id: 'password' as const, label: 'Password' },
            ] as const
          ).map((method) => {
            const active = authMethod === method.id;
            return (
              <button
                key={method.id}
                type="button"
                onClick={() => {
                  setAuthMethod(method.id);
                  if (method.id === 'password') setOtpSent(false);
                  setError('');
                }}
                className={`relative z-10 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'text-[#FFD600] dark:text-[#111827]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="signin-method-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 -z-10 rounded-lg bg-[#111827] dark:bg-[#FFD600]"
                  />
                )}
                {method.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[#059669] dark:text-emerald-300 text-xs font-medium">
            {notice}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {authMethod === 'otp' ? (
            !otpSent ? (
              <motion.form
                key="otp-email-step"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: SAMSUNG_EASE }}
                onSubmit={handleSendOtp}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor="signin-otp-email"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Email address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                    <Input
                      id="signin-otp-email"
                      type="email"
                      autoComplete="email"
                      placeholder="thabo@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="ux-btn-accent w-full min-h-[46px] px-5 text-sm cursor-pointer disabled:opacity-60"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending 6-digit code...</span>
                    </>
                  ) : (
                    <>
                      <span>Send 6-digit code</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="otp-code-step"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: SAMSUNG_EASE }}
                onSubmit={handleVerifyOtp}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor="signin-otp-code"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    6-digit verification code
                  </Label>
                  <Input
                    id="signin-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                    className="h-12 bg-[var(--surface)] border border-[var(--border-subtle)] text-center font-mono text-xl font-bold tracking-[0.35em] text-[var(--text-primary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                    required
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode('');
                      setNotice('');
                    }}
                    className="h-11 px-4 rounded-full border-[var(--border-subtle)] bg-[var(--surface)] text-xs font-semibold cursor-pointer"
                  >
                    Change email
                  </Button>
                  <button
                    type="submit"
                    className="ux-btn-accent flex-1 min-h-[44px] px-4 text-sm cursor-pointer disabled:opacity-60"
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>Verify &amp; sign in</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.form>
            )
          ) : (
            <motion.form
              key="password-step"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: SAMSUNG_EASE }}
              onSubmit={handlePasswordSignIn}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label
                  htmlFor="signin-email"
                  className="text-xs font-semibold text-[var(--text-primary)]"
                >
                  Email address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                  <Input
                    id="signin-email"
                    type="email"
                    autoComplete="email"
                    placeholder="thabo@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="signin-password"
                  className="text-xs font-semibold text-[var(--text-primary)]"
                >
                  Password
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)] pointer-events-none" />
                  <Input
                    id="signin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-12 h-11 bg-[var(--surface)] border border-[var(--border-subtle)] text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] rounded-xl focus-visible:ring-0 focus-visible:border-[#111827] dark:focus-visible:border-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="ux-btn-accent w-full min-h-[46px] px-5 text-sm cursor-pointer disabled:opacity-60"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] space-y-2.5 text-center">
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={onToggleForm}
            className="text-[var(--text-primary)] font-semibold hover:underline cursor-pointer"
          >
            Create account
          </button>
        </p>

        <button
          type="button"
          onClick={() => setIsHelpOpen(true)}
          className="w-full min-h-[38px] px-4 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <LifeBuoy className="w-3.5 h-3.5" />
          <span>Having trouble signing in? Contact Support</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full min-h-[40px] px-4 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <span>Just browsing? Continue to catalog</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <HelpSupportModal
        open={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        defaultEmail={email}
        defaultCategory="login_help"
        isSignedIn={false}
      />
    </div>
  );
}
